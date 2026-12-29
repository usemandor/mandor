import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..');

const workflow = parse(await readFile(join(ROOT, '.github/workflows/release.yml'), 'utf8'));
const cli = JSON.parse(await readFile(join(ROOT, 'apps/cli/package.json'), 'utf8'));
const { plan, build, smoke, draft, publish, pack } = workflow.jobs;
const {
    'smoke-package': smokePackage,
    'draft-package': draftPackage,
    'publish-package': publishPackage,
} = workflow.jobs;

function runsOf(job) {
    return job.steps.filter((step) => step.run !== undefined).map((step) => step.run);
}

function checkoutOf(job) {
    return job.steps.find((step) => step.uses?.startsWith('actions/checkout@'));
}

function nodeOf(job) {
    return job.steps.find((step) => step.uses?.startsWith('actions/setup-node@')).with;
}

/** Where the first run that holds `text` sits among the runs of a job, or -1 when none does. */
function indexOf(runs, text) {
    return runs.findIndex((run) => run.includes(text));
}

describe('the release workflow', () => {
    it('starts only from its button, for one app and one channel the updater follows', () => {
        expect(Object.keys(workflow.on)).toEqual(['workflow_dispatch']);

        const { app, channel, version } = workflow.on.workflow_dispatch.inputs;

        expect(app.options).toEqual(['request', 'realtime', 'cli']);
        expect(channel).toMatchObject({ options: ['beta', 'stable'], default: 'beta' });
        expect(version.default).toBe('');
    });

    it('plans the release on main, from every commit and tag, before a single build is paid for', () => {
        const runs = runsOf(plan).join('\n');

        expect(runs).toContain(`"$GITHUB_REF" != 'refs/heads/main'`);
        expect(checkoutOf(plan).with).toEqual({ 'fetch-depth': 0, 'persist-credentials': false });
        expect(runs).toContain('node tools/publish/release-plan.mjs "$APP" "$CHANNEL" "$VERSION"');
        expect(build.needs).toEqual(['plan', 'suite']);
    });

    /** No installer is built from a commit the three systems have not opened whole. */
    it('builds nothing for an app until the whole suite passed on the commit of the plan', () => {
        const { suite } = workflow.jobs;

        expect(suite).toEqual({
            name: 'suite',
            needs: 'plan',
            if: build.if,
            uses: '$/.github/workflows/e2e-full.yml',
            with: { ref: '${{ needs.plan.outputs.sha }}' },
        });
        // A job that needs a failed or skipped one is skipped, unless it says otherwise.
        expect(build.if).not.toMatch(/always|failure|cancelled/u);
    });

    /** The plan says what an app ships: installers go one way, the package of the CLI another. */
    it('builds installers only for an app that ships them, and packs only the CLI', () => {
        expect(build.if).toBe("needs.plan.outputs.ships == 'installers'");
        expect(pack.if).toBe("needs.plan.outputs.ships == 'npm'");
        expect(pack.needs).toBe('plan');
        expect(plan.outputs.ships).toBe('${{ steps.plan.outputs.ships }}');
        expect(plan.outputs.package).toBe('${{ steps.plan.outputs.package }}');
    });

    it('builds the commit of the plan, on every system, with the version of the plan', () => {
        expect(checkoutOf(build).with).toEqual({
            ref: '${{ needs.plan.outputs.sha }}',
            'persist-credentials': false,
        });
        expect([...build.strategy.matrix.os].sort()).toEqual([
            'macos-latest',
            'ubuntu-latest',
            'windows-latest',
        ]);

        const dist = runsOf(build).find((run) => run.startsWith('npm run dist'));

        expect(dist).toContain('--publish never');
        expect(dist).toContain('-c.extraMetadata.version=$VERSION');
    });

    it('refuses a mac app whose ad-hoc signature does not hold', () => {
        expect(build.env.CSC_IDENTITY_AUTO_DISCOVERY).toBe('false');
        expect(runsOf(build).join('\n')).toContain('codesign --verify --deep --strict');
    });

    it('installs and opens what it built on Linux and Windows, with the tests of main', () => {
        expect(smoke.needs).toEqual(['plan', 'build']);
        expect([...smoke.strategy.matrix.os].sort()).toEqual(['ubuntu-latest', 'windows-latest']);
        expect(checkoutOf(smoke).with).toEqual({ 'persist-credentials': false });
        expect(smoke.env.MANDOR_RELEASE_VERSION).toBe('${{ needs.plan.outputs.version }}');

        for (const run of runsOf(smoke).filter((line) => line.includes('playwright test'))) {
            expect(run).toMatch(/release-smoke$/u);
        }
    });

    /** Only the jobs that publish can write, and none of them runs code of the build it publishes. */
    it('writes from the drafts and the publishes only, which build nothing', () => {
        expect(workflow.permissions).toEqual({ contents: 'read' });

        for (const job of [plan, build, smoke, pack, smokePackage]) {
            expect(job.permissions).toBeUndefined();
        }

        for (const job of [draft, draftPackage]) {
            expect(job.permissions).toEqual({
                contents: 'write',
                'id-token': 'write',
                attestations: 'write',
            });
        }

        expect(publish.permissions).toEqual({ contents: 'write' });
        expect(publishPackage.permissions).toEqual({ contents: 'write', 'id-token': 'write' });

        for (const job of [draft, publish, draftPackage, publishPackage]) {
            expect(runsOf(job).join('\n')).not.toMatch(/npm (ci|install|run)/u);
        }
    });

    /** `--version` is read off the manifest at build time: the version goes in before the build. */
    it('packs the commit of the plan with its version, in a manifest that depends on nothing', () => {
        const runs = runsOf(pack);
        const version = indexOf(runs, 'npm pkg set "version=$VERSION" -w apps/cli');
        const built = indexOf(runs, 'npm run build -w apps/cli');
        const bare = indexOf(runs, 'npm pkg delete devDependencies scripts -w apps/cli');
        const packed = indexOf(runs, 'npm pack -w apps/cli');

        expect(checkoutOf(pack).with).toEqual({
            ref: '${{ needs.plan.outputs.sha }}',
            'persist-credentials': false,
        });
        expect(runs).toContain('npm ci --ignore-scripts');
        expect(version).toBeGreaterThanOrEqual(0);
        expect(built).toBeGreaterThan(version);
        expect(bare).toBeGreaterThan(built);
        expect(packed).toBeGreaterThan(bare);
    });

    /** A CI of somebody else may run the oldest node the manifest accepts: the smoke runs that one. */
    it('installs the package on Linux and Windows with its oldest node, and runs it by name', () => {
        const runs = runsOf(smokePackage).join('\n');

        expect(smokePackage.needs).toEqual(['plan', 'pack']);
        expect([...smokePackage.strategy.matrix.os].sort()).toEqual([
            'ubuntu-latest',
            'windows-latest',
        ]);
        expect(checkoutOf(smokePackage).with).toEqual({ 'persist-credentials': false });
        expect(`>=${String(nodeOf(smokePackage)['node-version'])}`).toBe(cli.engines.node);
        expect(runs).toContain('npm install --global --no-audit --no-fund ./release/*.tgz');
        expect(runs).toContain('mandor --version');
        expect(runs).toContain('node tools/cli/smoke-cli.mjs');
        expect(runs).toContain('"$VERSION"');
    });

    /** A person downloads the apps from the releases; the CLI comes from npm, never from there. */
    it('drafts the package with its checksum and attestation, never as the latest release', () => {
        const runs = runsOf(draftPackage).join('\n');
        const attest = draftPackage.steps.find((step) =>
            step.uses?.startsWith('actions/attest-build-provenance@'),
        );

        expect(draftPackage.needs).toEqual(['plan', 'smoke-package']);
        expect(runs).toContain('sha256sum *.tgz > SHA256SUMS');
        expect(attest.with).toEqual({ 'subject-checksums': 'release/SHA256SUMS' });
        expect(runs).toContain('--draft --target "$SHA"');
        expect(runs).toContain('--latest=false');
        expect(runs).toContain('release/*.tgz release/SHA256SUMS');
    });

    /** npm trusts this workflow in this environment: it hands the run a token, and none is kept. */
    it('publishes the drafted package to npm once a person approves, by OIDC, then tags it', () => {
        const runs = runsOf(publishPackage);
        const download = indexOf(runs, `gh release download "$TAG" --pattern '*.tgz'`);
        const npm = indexOf(runs, 'node tools/publish/npm-publish.mjs release');
        const tag = indexOf(runs, 'gh release edit "$TAG" --draft=false --latest=false');

        expect(publishPackage.environment).toBe('release');
        expect(publishPackage.needs).toEqual(['plan', 'draft-package']);
        expect(nodeOf(publishPackage)['registry-url']).toBe('https://registry.npmjs.org');
        expect(JSON.stringify(publishPackage)).not.toMatch(/secrets\.|NPM_TOKEN|NODE_AUTH_TOKEN/u);
        expect(download).toBeGreaterThanOrEqual(0);
        expect(npm).toBeGreaterThan(download);
        expect(tag).toBeGreaterThan(npm);
    });

    it('drafts the release only once the installers opened, with their checksums and attestation', () => {
        const runs = runsOf(draft).join('\n');
        const attest = draft.steps.find((step) =>
            step.uses?.startsWith('actions/attest-build-provenance@'),
        );

        expect(draft.needs).toEqual(['plan', 'smoke']);
        expect(runs).toContain(
            'sha256sum *.exe *.dmg *.zip *.AppImage *.deb *-THIRD-PARTY-NOTICES.txt > SHA256SUMS',
        );
        expect(attest.with).toEqual({ 'subject-checksums': 'release/SHA256SUMS' });
        expect(runs).toContain('--draft --target "$SHA"');
        expect(runs).toContain('--notes-file release-notes.md');
        expect(runs).toContain('release/latest*.yml release/beta*.yml release/alpha*.yml');
    });

    /**
     * MIT, BSD and Apache-2.0 ask for their notices beside each copy: the installers carry them,
     * and the release holds them too, named for it, so they can be read before a download.
     */
    it('attaches the notices of what the installers carry, under the name of the release', () => {
        const step = build.steps.find((each) => each.run?.includes('THIRD-PARTY-NOTICES.txt'));
        const upload = build.steps.find((each) =>
            each.uses?.startsWith('actions/upload-artifact@'),
        );

        expect(step.if).toBe("runner.os == 'Linux'");
        expect(step.run).toBe(
            'cp "apps/$APP/out/licenses/THIRD-PARTY-NOTICES.txt" "apps/$APP/dist/${PRODUCT// /-}-$VERSION-THIRD-PARTY-NOTICES.txt"',
        );
        expect(build.env.PRODUCT).toBe('${{ needs.plan.outputs.product }}');
        expect(upload.with.path).toContain(
            'apps/${{ needs.plan.outputs.app }}/dist/*-THIRD-PARTY-NOTICES.txt',
        );
        expect(runsOf(draft).join('\n')).toContain(
            'files+=(release/*.blockmap release/SHA256SUMS release/*-THIRD-PARTY-NOTICES.txt)',
        );
    });

    it('names the installers in full in the update files before the draft holds them', () => {
        const runs = runsOf(draft);
        const point = runs.findIndex((run) => run.includes('tools/publish/feed-files.mjs'));
        const create = runs.findIndex((run) => run.includes('gh release create "$TAG"'));

        expect(point).toBeGreaterThanOrEqual(0);
        expect(create).toBeGreaterThan(point);
    });

    it('publishes only once a person approves, and points the feed of the app at it afterwards', () => {
        const runs = runsOf(publish);
        const release = runs.findIndex((run) =>
            run.includes('gh release edit "$TAG" --draft=false'),
        );
        const feed = runs.findIndex((run) => run.includes('gh release upload "$FEED"'));

        expect(publish.environment).toBe('release');
        expect(publish.needs).toEqual(['plan', 'draft']);
        expect(release).toBeGreaterThanOrEqual(0);
        expect(feed).toBeGreaterThan(release);
        expect(runs[feed]).toContain('gh release download "$TAG"');
        expect(runs[feed]).toContain('--clobber');
        expect(runs[feed]).toContain('--prerelease --latest=false');
    });

    /** Part of this run, the drawing would hold the next release of the app and turn this one red. */
    it('starts the pictures of the site once an app is out, as a run it does not wait for', () => {
        const { shots } = workflow.jobs;
        const waiting = Object.values(workflow.jobs).filter((job) =>
            [job.needs].flat().includes('shots'),
        );

        expect(shots.needs).toBe('publish');
        expect(shots.uses).toBeUndefined();
        expect(shots['continue-on-error']).toBe(true);
        expect(shots.permissions).toEqual({ actions: 'write' });
        expect(runsOf(shots)).toEqual(['gh workflow run shots.yml --ref main']);
        expect(waiting).toEqual([]);
    });

    /** Two releases of one app write the same feed: the second waits, and neither is cut short. */
    it('runs one release of an app at a time', () => {
        expect(workflow.concurrency).toEqual({
            group: 'release-${{ inputs.app }}',
            'cancel-in-progress': false,
        });
    });
});
