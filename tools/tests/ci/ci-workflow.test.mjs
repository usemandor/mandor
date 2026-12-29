import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..');

function read(path) {
    return readFile(join(ROOT, path), 'utf8');
}

const workflow = parse(await read('.github/workflows/ci.yml'));
const cliManifest = JSON.parse(await read('apps/cli/package.json'));
const jobs = Object.entries(workflow.jobs).map(([id, job]) => ({ id, ...job }));

/** The one check `main` requires of this workflow, by the name it reports under. */
const REQUIRED = ['gate'];

/** The Linux jobs that check and test, which answer on their own runners. */
const LINUX = ['checks-linux', 'tests-linux', 'coverage-linux'];

/** The job that reads the scope of the change and makes the build every window opens. */
const BUILD = 'build-linux';

/**
 * What Windows and macOS add to the condition they already had: the queue runs them, and a pull
 * request runs them only with the label `ci:full`, which the scope reads live.
 */
const WHEN_ASKED =
    "(github.event_name == 'merge_group' || needs.build-linux.outputs.full == 'true')";

/** The condition of a job on Windows or macOS: what the scope decided for it, and being asked. */
function scoped(output) {
    return `needs.build-linux.outputs.${output} == 'true' && ${WHEN_ASKED}`;
}

/** The jobs whose ceiling is not the common one, measured on the hosted runners. */
const CEILINGS = {
    gate: 2,
    'build-linux': 10,
    'tests-linux': 10,
    'e2e-windows': 25,
    'e2e-macos': 25,
};

function job(name) {
    const found = jobs.find((each) => each.name === name);

    if (found === undefined) {
        throw new Error(`no job reports as ${name}`);
    }

    return found;
}

/** What a step runs, or the action it uses without the commit that pins it. */
function stepName(step) {
    return step.uses?.replace(/@[0-9a-f]{40}$/u, '') ?? step.run;
}

function commands(steps) {
    return steps.filter((step) => step.run !== undefined).map((step) => step.run);
}

describe('the workflow that gates a pull request (ci.yml)', () => {
    /** The queue runs this workflow on the tree it built, once; nothing else runs it. */
    it('runs on a pull request to main and on a merge queue entry, and on nothing else', () => {
        expect(Object.keys(workflow.on)).toEqual(['pull_request', 'merge_group']);
        expect(workflow.on.pull_request.branches).toEqual(['main']);
        expect(workflow.on.pull_request).not.toHaveProperty('types');
        expect(workflow.on.merge_group).toEqual({ types: ['checks_requested'] });
    });

    /**
     * `main` waits for `gate` and for nothing this workflow runs: a job can be added, renamed or
     * split without touching the ruleset. The names stay plain text because the reuse of an
     * earlier proof reads each job by the name it reported.
     */
    it('answers `main` from a job of its own, and names every job in plain text', () => {
        for (const name of REQUIRED) {
            expect(jobs.filter((each) => each.name === name)).toHaveLength(1);
        }

        // Only a part of a split job is named after its number, which the file of `e2e-jobs`
        // renders for the end-to-end and `unit-shards` for the tests.
        for (const each of jobs) {
            const plain = each.name.replace('${{ matrix.shard }}', 'shard');

            expect(plain, each.id).not.toContain('${{');
        }
    });

    /**
     * A hung job holds its runner until it gives up, six hours later. The tests on Linux and the
     * parts of the e2e on Windows and macOS get more than the rest: the slowest test fails near
     * the end, and its retry has to fit, because what it says of the failure is said when it ends.
     * The build is the one job that is made to be short.
     */
    it('puts a ceiling on every job', () => {
        for (const each of jobs) {
            const ceiling = CEILINGS[each.id] ?? 15;

            expect(each['timeout-minutes'], each.id).toBeGreaterThan(0);
            expect(each['timeout-minutes'], each.id).toBeLessThanOrEqual(ceiling);
        }
    });

    /**
     * The runners are free, so what a run costs is the time until it answers: the other systems
     * wait for the build they open and for nothing else. They keep the implicit `success()`,
     * which no status function in their condition may lift.
     */
    it('starts the other systems as soon as the build is there, beside the Linux checks', () => {
        for (const id of [BUILD, ...LINUX]) {
            const linux = workflow.jobs[id];

            expect(linux, id).not.toHaveProperty('needs');
            expect(linux, id).not.toHaveProperty('if');
            expect(linux['runs-on'], id).toBe('ubuntu-latest');

            for (const step of linux.steps) {
                expect(step, id).not.toHaveProperty('continue-on-error');
            }
        }

        for (const id of ['verify-windows', 'e2e-windows', 'e2e-macos']) {
            expect(workflow.jobs[id].needs, id).toBe(BUILD);
            expect(workflow.jobs[id], id).not.toHaveProperty('continue-on-error');

            for (const status of ['always()', 'failure()', 'cancelled()']) {
                expect(workflow.jobs[id].if, id).not.toContain(status);
            }
        }
    });

    /** The windows of Linux open on the build alone: the unit tests answer in parallel, not first. */
    it('opens the end-to-end of Linux as soon as the build is there, without the tests', () => {
        const linux = workflow.jobs['e2e-linux'];

        expect(linux.needs).toBe(BUILD);
        expect(linux).not.toHaveProperty('continue-on-error');

        for (const status of ['always()', 'failure()', 'cancelled()']) {
            expect(linux.if).not.toContain(status);
        }
    });

    /** A requirement on a job that is gone invalidates the workflow, and `main` never hears back. */
    it('waits only for jobs that exist, and keeps none of the aggregators the protection named', () => {
        for (const each of jobs) {
            for (const id of [each.needs ?? []].flat()) {
                expect(workflow.jobs, `${each.id} needs ${id}`).toHaveProperty(id);
            }
        }

        expect(workflow.jobs).not.toHaveProperty('verify-linux');

        for (const aggregator of ['e2e (windows-latest)', 'e2e (macos-latest)']) {
            expect(jobs.map((each) => each.name)).not.toContain(aggregator);
        }
    });

    it('reads what the change touches, labels included, before installing anything', () => {
        const linux = job('build (ubuntu-latest)');
        const scope = linux.steps.findIndex((step) => step.id === 'scope');
        const install = linux.steps.findIndex((step) => step.run?.startsWith('npm ci'));

        expect(linux.steps[scope].run).toContain('node tools/ci/changed-scope.mjs');
        expect(scope).toBeLessThan(install);
        const names = ['e2e', 'verify-windows', 'e2e-windows', 'e2e-macos'];

        expect(linux.outputs).toEqual(
            Object.fromEntries(
                [...names, 'cli', 'full'].map((name) => [
                    name,
                    `\${{ steps.scope.outputs.${name} }}`,
                ]),
            ),
        );
        // The diff needs the base, and a shallow checkout has none.
        expect(linux.steps[0].with['fetch-depth']).toBe(0);
    });

    /**
     * The labels in the event are the ones the pull request had when it was pushed. Read live,
     * a label added afterwards counts on the next run of the workflow, rerun included.
     */
    /**
     * The commit under test and the run itself, read from the run: the branch alone would count
     * this run among the earlier ones, and a commit named by the event is the one pushed.
     */
    it('tells the scope which run and which commit are this one', () => {
        const scope = job('build (ubuntu-latest)').steps.find((step) => step.id === 'scope');

        expect(scope.env).toMatchObject({
            HEAD_REF: '${{ github.head_ref }}',
            RUN_ID: '${{ github.run_id }}',
        });
    });

    /**
     * A queue entry has no pull request: its range is the one the queue built, the labels are not
     * asked for, and the script is told which event it is reading.
     */
    it('reads the range the queue built when a queue entry runs', () => {
        const scope = job('build (ubuntu-latest)').steps.find((step) => step.id === 'scope');

        expect(scope.env.CI_EVENT).toBe('${{ github.event_name }}');
        expect(scope.env.HEAD_SHA).toBe(
            '${{ github.event.pull_request.head.sha || github.event.merge_group.head_sha }}',
        );
        expect(scope.env.QA_BASE).toBe(
            "${{ github.event.merge_group.base_sha || format('origin/{0}', github.base_ref) }}",
        );
        expect(scope.env).not.toHaveProperty('QA_LABELS');
        expect(scope.run).toMatch(/if \[ "\$CI_EVENT" != merge_group \]; then[\s\S]*gh pr view/u);
    });

    it('reads the labels live and not from the event that started the run', () => {
        const scope = job('build (ubuntu-latest)').steps.find((step) => step.id === 'scope');

        expect(JSON.stringify(scope)).not.toContain('github.event.pull_request.labels');
        expect(scope.run).toContain('gh pr view');
        expect(workflow.permissions).toEqual({
            // What the earlier runs of the pull request left green.
            actions: 'read',
            contents: 'read',
            'pull-requests': 'read',
        });
    });

    /**
     * Linux opens its window for every change that reaches one. Windows and macOS open where the
     * files reach them, and only for the queue or for a pull request that asked with `ci:full`.
     */
    it('opens Windows and macOS only where the change reaches them, and only when asked', () => {
        expect(workflow.jobs['e2e-linux'].if).toBe("needs.build-linux.outputs.e2e == 'true'");
        expect(workflow.jobs['e2e-windows'].if).toBe(scoped('e2e-windows'));
        expect(workflow.jobs['e2e-macos'].if).toBe(scoped('e2e-macos'));
        expect(workflow.jobs['verify-windows'].if).toBe(scoped('verify-windows'));
    });

    /**
     * The pull request answers with Linux and the queue with every system, so a pull request
     * never fails on what the queue would let through. What a condition says of the event is the
     * widening above and nothing else: once it is taken out, no job and no step mentions the pull
     * request or the event, so none can run for a pull request and not for the queue.
     */
    it('every job of a pull request is a subset of the merge queue', () => {
        const costly = jobs.filter((each) =>
            ['windows-latest', 'macos-latest'].includes(each['runs-on']),
        );

        expect(costly.map((each) => each.id)).toEqual([
            'verify-windows',
            'e2e-windows',
            'e2e-macos',
        ]);

        for (const each of jobs) {
            const conditions = [each.if, ...each.steps.map((step) => step.if)]
                .filter((condition) => condition !== undefined)
                .map((condition) => condition.replaceAll(WHEN_ASKED, ''));

            for (const rest of conditions) {
                expect(rest, each.name).not.toContain('pull_request');
                expect(rest, each.name).not.toContain('github.event');
            }
        }

        for (const each of costly) {
            expect(each.if, each.name).toContain(WHEN_ASKED);
        }

        for (const each of jobs.filter((other) => !costly.includes(other))) {
            expect(each.if ?? '', each.name).not.toContain(WHEN_ASKED);
        }
    });

    /** Static checks, the window tests and coverage answer the same on every system. */
    it('runs on Windows only what the system can change: the node tests', () => {
        const windows = workflow.jobs['verify-windows'];

        expect(windows['runs-on']).toBe('windows-latest');
        expect(commands(windows.steps)).toEqual([
            'npm ci --ignore-scripts',
            "npx vitest run '--project=node*' --shard=${{ matrix.shard }}/2 $(node tools/ci/windows-tests.mjs)",
        ]);
    });

    /** Verification never starts an app, so it never downloads the Electron that installs one. */
    it('builds once on Linux without the install scripts and keeps the build for every window', () => {
        const build = job('build (ubuntu-latest)');
        const upload = build.steps.find((step) => step.uses?.startsWith('actions/upload-artifact'));

        expect(commands(build.steps).slice(1)).toEqual([
            'npm ci --ignore-scripts',
            'npm run build',
        ]);
        expect(commands(job('checks (ubuntu-latest)').steps)).toEqual([
            'npm ci --ignore-scripts',
            'npm run verify:checks',
        ]);
        expect(upload.if).toBe("steps.scope.outputs.e2e == 'true'");
        expect(upload.with.name).toBe('build');
        expect(upload.with.path).toBe('apps/*/out');
    });

    /** A run that failed is the one whose slow files are wanted most: the tables are written anyway. */
    it('writes the tables of timings after the tests, whether they passed or not', () => {
        for (const id of ['tests-linux', 'coverage-linux']) {
            const { steps } = workflow.jobs[id];
            const timings = steps.findIndex((step) => step.run?.includes('test-timings.mjs'));

            expect(steps[timings - 1].run, id).toMatch(/^(?:npx vitest|node tools\/coverage)/u);
            expect(steps[timings].run, id).toBe('node tools/ci/test-timings.mjs .vitest/*.json');
            expect(steps[timings].if, id).toBe('always()');
        }
    });

    /** The tests need no scope and no history: only the build reads the range of the change. */
    it('leaves the scope and the full history to the build, and the tests with neither', () => {
        for (const id of ['tests-linux', 'coverage-linux']) {
            const tests = workflow.jobs[id];

            expect(tests, id).not.toHaveProperty('outputs');
            expect(
                tests.steps.some((step) => step.id === 'scope'),
                id,
            ).toBe(false);
            expect(tests.steps[0].with, id).not.toHaveProperty('fetch-depth');
        }
    });

    /**
     * The command line runs on the node of whoever installs it. Its install and build take the
     * node of the repo; its tests and the built program then run on the floor its manifest
     * accepts, and only once the change reaches what it ships.
     */
    it('runs the command line on the oldest node it accepts, where the change reaches it', () => {
        const cli = job('cli on node 22 (ubuntu-latest)');
        const nodes = cli.steps
            .filter((step) => step.uses?.startsWith('actions/setup-node'))
            .map((step) => String(step.with['node-version']));
        const floor = cliManifest.engines.node.replace('>=', '');

        expect(cli.needs).toBe(BUILD);
        expect(cli.if).toBe("needs.build-linux.outputs.cli == 'true'");
        expect(nodes).toEqual(['26', floor]);
        expect(cli.steps.map(stepName).slice(3)).toEqual([
            'npm run build -w apps/cli',
            'actions/setup-node',
            "npx vitest run '--project=node*' apps/cli packages/runner",
            'node tools/cli/smoke-cli.mjs apps/cli/dist/mandor.mjs',
        ]);
    });
});
