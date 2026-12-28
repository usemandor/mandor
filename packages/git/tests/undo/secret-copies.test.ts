import { describe, expect, it } from 'vitest';

import { changeTexts } from '../../src/history/change-texts.js';
import { readHistoryEntry } from '../../src/history/read-history-entry.js';
import { undoChange } from '../../src/undo/undo-change.js';
import { committed, origins, read, WS } from '../support/origin.js';

const origin = origins();

const SECRET = 's3cr3t';

function environment(value: string, secret: string): string {
    return `id: prod\nname: Prod\nvariables:\n  - name: token\n    enabled: true\n    secret: ${secret}\n    value: "${value}"\n`;
}

const COPIES = [
    { what: 'a copy with another name', path: `${WS}/environments/Prod.yaml` },
    { what: 'the backup of an editor', path: `${WS}/environments/x.yaml.bak` },
    { what: 'a copy in another folder', path: `${WS}/docs/env-copy.yaml` },
];

const TEXTS = [
    ...COPIES.map((copy) => ({ ...copy, text: environment(SECRET, 'true') })),
    {
        what: 'a copy in JSON',
        path: `${WS}/environments/prod.json`,
        text: `// prod\n{"variables": [{"name": "token", "secret": true, "value": "${SECRET}"}]}\n`,
    },
    {
        what: 'a copy that does not read',
        path: `${WS}/environments/broken.yaml.bak`,
        text: `variables:\n  - secret: true\n value: ${SECRET}\n`,
    },
    {
        what: 'an environment whose mark says yes',
        path: `${WS}/environments/dev.yaml`,
        text: environment(SECRET, 'yes'),
    },
];

async function shown(root: string, id: string): Promise<string> {
    const entry = await readHistoryEntry(root, id);
    const texts = await Promise.all((entry?.files ?? []).map((file) => changeTexts(root, file)));

    return JSON.stringify(texts);
}

describe('the value of a secret in the history', () => {
    it.each(TEXTS)('is not shown from $what', async ({ path, text }) => {
        const { root } = await origin();
        const added = await committed(root, { [path]: text });
        const removed = await committed(root, { [path]: null });

        expect(await shown(root, added)).not.toContain(SECRET);
        expect(await shown(root, removed)).not.toContain(SECRET);
    });

    it.each(TEXTS)('does not come back with $what', async ({ path, text }) => {
        const { root } = await origin();

        await committed(root, { [path]: text });

        const id = await committed(root, { [path]: null });

        await undoChange(root, id, {});

        expect((await read(root, path)) ?? '').not.toContain(SECRET);
    });

    it('names the copy that stays out because its value cannot be taken out of it', async () => {
        const { root } = await origin();
        const path = `${WS}/environments/broken.yaml.bak`;

        await committed(root, { [path]: `variables:\n  - secret: true\n value: ${SECRET}\n` });

        const id = await committed(root, { [path]: null });

        expect(await undoChange(root, id, {})).toMatchObject({
            status: 'done',
            left: ['broken.yaml.bak'],
        });
        expect(await read(root, path)).toBeNull();
    });

    it('is not shown from a copy that was marked after', async () => {
        const { root } = await origin();
        const path = `${WS}/environments/Prod.yaml`;

        await committed(root, { [path]: environment(SECRET, 'false') });

        const id = await committed(root, { [path]: environment('', 'true') });

        expect(await shown(root, id)).not.toContain(SECRET);
    });

    it('does not come back with an environment that was marked as it moved', async () => {
        const { root } = await origin();
        const path = `${WS}/environments/prod.yaml`;

        await committed(root, { [path]: environment(SECRET, 'false') });

        const id = await committed(root, {
            [path]: null,
            'workspaces/blog/environments/prod.yaml': environment('', 'true'),
        });

        expect(await undoChange(root, id, {})).toMatchObject({ status: 'done' });
        expect(await read(root, path)).not.toContain(SECRET);
        expect(await read(root, path)).toContain('secret: true');
    });

    it('leaves a doc that only talks about the mark as it is', async () => {
        const { root } = await origin();
        const path = `${WS}/docs/secrets.md`;
        const text = '# Secrets\n\nMark the variable in its environment:\n\nsecret: true\n';
        const added = await committed(root, { [path]: text });
        const removed = await committed(root, { [path]: null });

        expect(await shown(root, added)).toContain('Mark the variable');
        expect(await undoChange(root, removed, {})).toMatchObject({ status: 'done', left: [] });
        expect(await read(root, path)).toBe(text);
    });
});
