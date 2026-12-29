import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

import { bodyOf } from '../../site/shots/pr-body.mjs';
import { pagesShowing } from '../../site/shots/used-by.mjs';

const ROOT = join(import.meta.dirname, '../../..');

const workflow = parse(await readFile(join(ROOT, '.github/workflows/shots.yml'), 'utf8'));
const { shots } = workflow.jobs;
const script = shots.steps.map((step) => step.run ?? '').join('\n');

describe('the shots workflow', () => {
    it('runs when a release calls it or from its button, one at a time', () => {
        expect(Object.keys(workflow.on).sort()).toEqual(['workflow_call', 'workflow_dispatch']);
        expect(workflow.concurrency).toEqual({ group: 'shots', 'cancel-in-progress': false });
    });

    it('writes the branch and its pull request, and nothing else', () => {
        expect(workflow.permissions).toEqual({ contents: 'read' });
        expect(shots.permissions).toEqual({ contents: 'write', 'pull-requests': 'write' });
        expect(shots['timeout-minutes']).toBeLessThanOrEqual(40);
    });

    it('never merges and never forces a push', () => {
        expect(script).not.toMatch(/gh pr merge|enqueuePullRequest|--force|push\s+-f\b|\+HEAD:/u);
    });

    it('draws with the script of the repository, taking the scenes as data', () => {
        const draw = shots.steps.find((step) => step.id === 'draw');

        expect(draw.run).toContain('node tools/site/shots/docker.mjs $SCENES');
        expect(draw.env).toEqual({ SCENES: '${{ inputs.scenes }}' });
        expect(script).not.toContain('${{');
    });
});

describe('the text of its pull request', () => {
    const pages = [
        { page: 'site/docs/pages/en/apps/origins.html', text: 'shots/apps-conflict-en-dark.png' },
        { page: 'site/layout.html', text: '{{site}}shots/card.png' },
    ];
    const body = bodyOf({
        pages,
        repository: 'owner/name',
        before: 'aaa',
        after: 'bbb',
        added: ['site/shots/card.png'],
        changed: [
            'site/docs/shots/apps-conflict-en-dark.png',
            'site/docs/shots/apps-conflict-en-light.png',
            'site/shots/card.png',
        ],
    });

    it('shows each scene before and after, at the commit of each', () => {
        const file = 'site/docs/shots/apps-conflict-en-light.png';

        expect(body).toContain(
            `![antes](https://raw.githubusercontent.com/owner/name/aaa/${file})`,
        );
        expect(body).toContain(
            `![después](https://raw.githubusercontent.com/owner/name/bbb/${file})`,
        );
        expect(body.match(/^### /gmu)).toHaveLength(2);
    });

    it('names the pages that show each picture', () => {
        expect(body).toContain('Se ve en: `site/docs/pages/en/apps/origins.html`');
        expect(body).toContain('Se ve en: `site/layout.html`');
    });

    it('shows a new picture without a before', () => {
        expect(body).toContain('| no existía |');
    });

    it('finds a picture by its whole name', () => {
        expect(pagesShowing(pages, 'site/shots/apps-conflict-en-light.png')).toEqual([]);
    });
});
