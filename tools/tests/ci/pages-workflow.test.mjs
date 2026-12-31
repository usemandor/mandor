import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..');

const workflow = parse(await readFile(join(ROOT, '.github/workflows/pages.yml'), 'utf8'));
const release = parse(await readFile(join(ROOT, '.github/workflows/release.yml'), 'utf8'));
const { build, deploy } = workflow.jobs;

describe('the pages workflow', () => {
    it('publishes from main, after a release or from its button, and never on a pull request', () => {
        expect(Object.keys(workflow.on).sort()).toEqual([
            'push',
            'workflow_call',
            'workflow_dispatch',
        ]);
        expect(workflow.on.push.branches).toEqual(['main']);
        expect(workflow.on.push.paths).toEqual([
            'site/**',
            'tools/site/**',
            'packages/interop-formats/contract/**',
            'packages/schema/src/bundle/bundle-format.ts',
            '.github/workflows/pages.yml',
        ]);
    });

    it('is called by a release once it published, with the rights the deploy needs', () => {
        expect(release.jobs.pages).toEqual({
            name: 'pages',
            needs: ['publish', 'publish-package'],
            if: "always() && (needs.publish.result == 'success' || needs['publish-package'].result == 'success')",
            permissions: { contents: 'read', pages: 'write', 'id-token': 'write' },
            uses: '$/.github/workflows/pages.yml',
        });
        expect(build.if).toBeUndefined();
    });

    it('reads the repository and writes only the pages, from the deploy job', () => {
        expect(workflow.permissions).toEqual({ contents: 'read' });
        expect(build.permissions).toBeUndefined();
        expect(deploy.permissions).toEqual({ pages: 'write', 'id-token': 'write' });
        expect(deploy.environment.name).toBe('github-pages');
        expect(deploy.needs).toBe('build');
    });

    it('builds the site from main with the script the tests check, and uploads that folder', () => {
        const checkout = build.steps.find((step) => step.uses?.startsWith('actions/checkout'));
        const run = build.steps.find((step) => step.run !== undefined);
        const upload = build.steps.find((step) =>
            step.uses?.startsWith('actions/upload-pages-artifact'),
        );

        // The whole history: without it the sitemap knows no date of any page.
        expect(checkout.with).toEqual({
            ref: 'main',
            'fetch-depth': 0,
            'persist-credentials': false,
        });
        expect(run.run).toBe('node tools/site/build-site.mjs --out site/out');
        expect(upload.with.path).toBe('site/out');
    });

    /** A run tried again still holds the site of its first try, and two of one name are refused. */
    it('deploys the site its own try built', () => {
        const upload = build.steps.find((step) =>
            step.uses?.startsWith('actions/upload-pages-artifact'),
        );
        const name = 'github-pages-${{ github.run_attempt }}';

        expect(upload.with.name).toBe(name);
        expect(build.outputs.site).toBe(name);
        expect(deploy.steps[0].with).toEqual({ artifact_name: '${{ needs.build.outputs.site }}' });
    });

    /** A second publication waits for the first: cancelling it could leave the site half moved. */
    it('publishes one site at a time and cuts none short', () => {
        expect(workflow.concurrency).toEqual({ group: 'pages', 'cancel-in-progress': false });
    });
});
