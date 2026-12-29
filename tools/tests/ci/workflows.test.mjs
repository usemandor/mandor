import { readdir, readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { isScalar, parse, parseDocument, visit } from 'yaml';

/** Every workflow and every local action, the files that can say `uses:`. */
async function automationFiles() {
    const workflows = (await readdir('.github/workflows')).map(
        (name) => `.github/workflows/${name}`,
    );
    const actions = (await readdir('.github/actions')).map(
        (name) => `.github/actions/${name}/action.yml`,
    );

    return Promise.all(
        [...workflows, ...actions].map(async (path) => ({
            path,
            source: await readFile(path, 'utf8'),
        })),
    );
}

/** The steps of a workflow, or of a composite action. */
function stepsOf(document) {
    const jobs = Object.values(document.jobs ?? {});

    return [...jobs.flatMap((job) => job.steps ?? []), ...(document.runs?.steps ?? [])];
}

describe('workflows', () => {
    it('reserves the checks for pull requests targeting main and for the merge queue', async () => {
        for (const name of ['ci', 'qa', 'installers']) {
            const source = await readFile(`.github/workflows/${name}.yml`, 'utf8');
            const workflow = parse(source);

            expect(workflow.on.pull_request.branches).toEqual(['main']);
            expect(workflow.on).not.toHaveProperty('push');
        }
    });

    /** The queue runs the two checks `main` requires; the rest start from a pull request alone. */
    it('runs the merge queue through the gate and the contribution rules and nothing else', async () => {
        const names = await readdir('.github/workflows');
        const sources = await Promise.all(
            names.map((name) => readFile(`.github/workflows/${name}`, 'utf8')),
        );
        const onQueue = names.filter((_, index) =>
            Object.hasOwn(parse(sources[index]).on, 'merge_group'),
        );

        expect(onQueue.sort()).toEqual(['ci.yml', 'qa.yml']);

        for (const name of onQueue) {
            const workflow = parse(sources[names.indexOf(name)]);

            expect(workflow.on.merge_group).toEqual({ types: ['checks_requested'] });
        }
    });

    /** A workflow left behind by a rename runs its jobs a second time, and bills them twice. */
    it('runs a pull request through the gate, the contribution rules, the installers and the update test and nothing else', async () => {
        const names = await readdir('.github/workflows');
        const sources = await Promise.all(
            names.map((name) => readFile(`.github/workflows/${name}`, 'utf8')),
        );
        const onPullRequest = names.filter((_, index) =>
            Object.hasOwn(parse(sources[index]).on, 'pull_request'),
        );

        expect(onPullRequest.sort()).toEqual([
            'ci.yml',
            'installers.yml',
            'qa.yml',
            'update-e2e.yml',
        ]);
    });

    /** A hung job bills until the runner gives up, six hours later. */
    it('puts a ceiling on every job of every workflow', async () => {
        for (const name of await readdir('.github/workflows')) {
            const workflow = parse(await readFile(`.github/workflows/${name}`, 'utf8'));

            // A job that calls another workflow runs the jobs of that file, which this loop
            // checks on its own turn; a call cannot carry a ceiling.
            const own = Object.entries(workflow.jobs).filter(([, job]) => job.uses === undefined);

            for (const [id, job] of own) {
                expect(job['timeout-minutes'], `${name} ${id}`).toBeGreaterThan(0);
            }
        }
    });
});

/**
 * A tag moves to another commit; the commit of a hash does not. Dependabot raises the version and
 * the comment together. zizmor says the same on GitHub: this answers before the push.
 */
describe('what the workflows trust', () => {
    it('pins every remote action to a commit, with its version beside it', async () => {
        const pinned = /^[\w.-]+\/[\w./-]+@[0-9a-f]{40}$/u;
        let remote = 0;

        for (const { path, source } of await automationFiles()) {
            visit(parseDocument(source), {
                Pair(_, pair) {
                    if (!isScalar(pair.key) || pair.key.value !== 'uses') {
                        return;
                    }

                    const uses = String(pair.value?.value);

                    // `./` loads whatever sits in the workspace at that moment, and an earlier step
                    // could have put something else there; `$/` is the commit the run started from.
                    expect(uses, path).not.toMatch(/^\.\//u);

                    if (uses.startsWith('$/')) {
                        return;
                    }

                    remote += 1;
                    expect(uses, path).toMatch(pinned);
                    expect(pair.value?.comment, `${path} ${uses}`).toMatch(/^ v\d+\.\d+\.\d+$/u);
                },
            });
        }

        expect(remote).toBeGreaterThan(0);
    });

    /**
     * `workflow_run` and `pull_request_target` run with this repository's rights on behalf of
     * another run: a run that needs another one calls it.
     */
    it('lets no run borrow the rights of another', async () => {
        for (const { path, source } of await automationFiles()) {
            const triggers = Object.keys(parse(source).on ?? {});

            expect(triggers, path).not.toContain('workflow_run');
            expect(triggers, path).not.toContain('pull_request_target');
        }
    });

    /** No step needs the token on disk: the one that pushes hands git the token of its own env. */
    it('leaves no token in the checkout of any job', async () => {
        const files = await automationFiles();
        const checkouts = files.flatMap(({ path, source }) =>
            stepsOf(parse(source))
                .filter((step) => step.uses?.startsWith('actions/checkout@'))
                .map((step) => ({ path, step })),
        );

        for (const { path, step } of checkouts) {
            expect(step.with?.['persist-credentials'], path).toBe(false);
        }

        expect(checkouts.length).toBeGreaterThan(0);
    });

    it('asks zizmor for a hash on every remote action, and runs it among the contribution rules', async () => {
        const policy = parse(await readFile('.github/zizmor.yml', 'utf8'));
        const qa = parse(await readFile('.github/workflows/qa.yml', 'utf8'));
        const zizmor = stepsOf(qa).find((step) =>
            step.uses?.startsWith('zizmorcore/zizmor-action@'),
        );

        expect(policy.rules['unpinned-uses'].config.policies).toEqual({ '*': 'hash-pin' });
        expect(zizmor?.with).toEqual({ 'advanced-security': false });
        expect(qa.permissions).toEqual({ contents: 'read' });
    });

    it('keeps Dependabot reading the local actions as well as the workflows', async () => {
        const { updates } = parse(await readFile('.github/dependabot.yml', 'utf8'));
        const actions = updates.find((update) => update['package-ecosystem'] === 'github-actions');

        expect(actions.directories).toEqual(['/', '/.github/actions/*']);
    });
});

describe('weekly security', () => {
    it('audits on a schedule and never on a pull request or a push', async () => {
        const source = await readFile('.github/workflows/security.yml', 'utf8');
        const workflow = parse(source);

        expect(Object.keys(workflow.on).sort()).toEqual(['schedule', 'workflow_dispatch']);
        expect(workflow.permissions).toEqual({ contents: 'read' });
    });

    /** Scorecard publishes only from a workflow whose job holds its documented steps and no `env`. */
    it('measures the repository on a schedule, with the one job holding the permissions it needs', async () => {
        const workflow = parse(await readFile('.github/workflows/scorecard.yml', 'utf8'));
        const [job] = Object.values(workflow.jobs);

        expect(Object.keys(workflow.on).sort()).toEqual(['schedule', 'workflow_dispatch']);
        expect(workflow.permissions).toEqual({});
        expect(workflow).not.toHaveProperty('env');
        expect(workflow).not.toHaveProperty('defaults');
        expect(job.permissions).toEqual({
            actions: 'read',
            contents: 'read',
            'id-token': 'write',
            'security-events': 'write',
        });
        expect(job.steps.map((step) => step.uses.split('@')[0])).toEqual([
            'actions/checkout',
            'ossf/scorecard-action',
            'github/codeql-action/upload-sarif',
        ]);
        expect(job.steps[1].with.publish_results).toBe(true);
    });

    it('asks Dependabot for every ecosystem once a week and groups what it can', async () => {
        const source = await readFile('.github/dependabot.yml', 'utf8');
        const { updates } = parse(source);

        expect(updates.map((update) => update['package-ecosystem']).sort()).toEqual([
            'github-actions',
            'npm',
        ]);

        for (const update of updates) {
            expect(update.schedule.interval).toBe('weekly');
            expect(update.groups).toBeDefined();
        }
    });
});
