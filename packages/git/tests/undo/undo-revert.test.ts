import { access } from 'node:fs/promises';
import { join } from 'node:path';

import { writeConflict } from '@mandor/store-fs';
import { describe, expect, it } from 'vitest';

import { readHistoryEntry } from '../../src/history/read-history-entry.js';
import { commitAll } from '../../src/repo/commit-all.js';
import { applyUndo } from '../../src/undo/apply-undo.js';
import { planUndo } from '../../src/undo/plan-undo.js';
import { undoChange } from '../../src/undo/undo-change.js';
import {
    COL,
    committed,
    CREATE,
    origins,
    QA,
    read,
    saved,
    SHOW,
    tree,
    WS,
} from '../support/origin.js';

const origin = origins();

const COL_FILE = `${COL}/collection.yaml`;

/** Takes a change back and saves what that wrote, the way its caller does. */
async function takenBack(root: string, id: string, ask = {}) {
    const result = await undoChange(root, id, ask);

    await commitAll(root, 'restore a change');

    return result;
}

describe('reverting an edit', () => {
    const EDITED = 'name: Crear pedido\nurl: https://api.test/v2\nmethod: POST\n';

    it('puts the earlier text back', async () => {
        const { root } = await origin();
        const before = await tree(root);
        const id = await saved(root, { [CREATE]: EDITED });

        expect(await takenBack(root, id)).toMatchObject({ status: 'done', kind: 'revert' });
        expect(await tree(root)).toBe(before);
    });

    it('keeps what was changed since in other fields', async () => {
        const { root } = await origin();
        const id = await saved(root, { [CREATE]: EDITED });

        await saved(root, { [CREATE]: EDITED.replace('POST', 'PUT') });
        await takenBack(root, id);

        expect(await read(root, CREATE)).toBe(
            'name: Crear pedido\nurl: https://api.test/orders\nmethod: PUT\n',
        );
    });

    it('writes nothing when the same field was changed since', async () => {
        const { root } = await origin();
        const id = await saved(root, { [CREATE]: EDITED, [SHOW]: null });
        const later = EDITED.replace('v2', 'v3');

        await saved(root, { [CREATE]: later });

        expect(await undoChange(root, id, {})).toEqual({
            status: 'blocked',
            blocks: [{ reason: 'conflict', name: 'Crear pedido' }],
        });
        expect(await read(root, CREATE)).toBe(later);
        expect(await read(root, SHOW)).toBeNull();
    });

    it('blocks a file that says no name in either side without making one up', async () => {
        const { root } = await origin();
        const path = `${COL}/bare.yaml`;

        await saved(root, { [path]: 'url: /a\n' });

        const id = await saved(root, { [path]: 'url: /b\n' });

        await saved(root, { [path]: 'url: /c\n' });

        expect(await undoChange(root, id, {})).toEqual({
            status: 'blocked',
            blocks: [{ reason: 'conflict', name: '' }],
        });
    });

    it('does not bring back a file deleted since', async () => {
        const { root } = await origin();
        const id = await saved(root, { [CREATE]: EDITED });

        await saved(root, { [CREATE]: null });

        expect(await undoChange(root, id, {})).toMatchObject({
            blocks: [{ reason: 'changed-since' }],
        });
    });

    it('removes what a change created, unless it was edited since', async () => {
        const { root } = await origin();
        const added = `${WS}/collections/payments/collection.yaml`;
        const id = await saved(root, { [added]: 'name: Pagos\n' });

        await takenBack(root, id);

        expect(await read(root, added)).toBeNull();
        expect(await undoChange(root, id, {})).toEqual({ status: 'nothing' });

        const again = await saved(root, { [added]: 'name: Pagos\n' });

        await saved(root, { [added]: 'name: Cobros\n' });

        expect(await undoChange(root, again, {})).toMatchObject({
            blocks: [{ reason: 'changed-since', name: 'Pagos' }],
        });
    });

    it('does not write over what took the place of a deleted file', async () => {
        const { root } = await origin();
        const id = await saved(root, { [SHOW]: null });

        await saved(root, { [SHOW]: 'name: Nuevo\n' });

        expect(await undoChange(root, id, {})).toMatchObject({
            blocks: [{ reason: 'occupied', name: 'Ver pedido' }],
        });
    });

    it('can take back the lists of order a change only moved', async () => {
        const { root } = await origin();
        const before = await tree(root);
        const id = await saved(root, {
            [COL_FILE]: 'name: Pedidos\norder:\n  - show\n  - create\n',
        });

        await takenBack(root, id);

        expect(await tree(root)).toBe(before);
    });
});

describe('a file with a conflict open', () => {
    it('is left for the person to answer first', async () => {
        const { root } = await origin();
        const id = await saved(root, { [CREATE]: 'name: Crear pedido\nurl: https://a.test\n' });

        await writeConflict(root, {
            path: CREATE,
            source: 'merge',
            base: null,
            theirs: 'name: Crear pedido\nurl: https://b.test\n',
            at: '2026-01-01T00:00:00.000Z',
        });

        expect(await undoChange(root, id, {})).toMatchObject({
            blocks: [{ reason: 'in-conflict' }],
        });
    });
});

describe('the values of secret variables', () => {
    const HELD = (value: string, secret: boolean) =>
        `id: qa\nname: QA\nvariables:\n  - name: token\n    enabled: true\n    secret: ${String(secret)}\n    value: ${value}\n`;

    it('never come back from the history', async () => {
        const { root } = await origin();

        await saved(root, { [QA]: HELD('s3cr3t', false) });
        await saved(root, { [QA]: HELD('""', true) });

        const id = await saved(root, { [QA]: null });

        await takenBack(root, id);

        expect(await read(root, QA)).toBe(HELD('""', true));
    });

    it('are not written back by reverting the change that made them secret', async () => {
        const { root } = await origin();

        await saved(root, { [QA]: HELD('s3cr3t', false) });

        const id = await saved(root, { [QA]: HELD('""', true) });

        await takenBack(root, id);

        expect(await read(root, QA)).not.toContain('s3cr3t');
        expect(await read(root, QA)).toContain('secret: true');
    });

    it('stop the restore of a text that marks one and cannot be read', async () => {
        const { root } = await origin();

        await committed(root, { [QA]: 'variables:\n  - secret: true\n value: s3cr3t\n' });

        const id = await committed(root, { [QA]: null });

        expect(await undoChange(root, id, {})).toMatchObject({
            blocks: [{ reason: 'unreadable' }],
        });
    });
});

describe('carrying out a plan', () => {
    it('removes the folders a deletion leaves empty', async () => {
        const { root } = await origin();
        const nested = `${COL}/deep/folder.yaml`;
        const id = await saved(root, { [nested]: 'name: Hondo\n' });
        const entry = await readHistoryEntry(root, id);

        if (entry === null) {
            throw new Error('the change just saved is not in the history');
        }

        const { plan } = await planUndo(root, entry, {});

        expect(await applyUndo(root, id, plan)).toEqual({ paths: [nested], left: [] });
        await expect(access(join(root, `${COL}/deep`))).rejects.toThrow();
    });
});
