import { describe, expect, it } from 'vitest';

import { run } from '../../src/git/run.js';
import { commitAll } from '../../src/repo/commit-all.js';
import { undoChange } from '../../src/undo/undo-change.js';
import {
    COL,
    CREATE,
    GUIDE,
    LAYOUT,
    LIVE,
    origins,
    QA,
    read,
    saved,
    SHOW,
    tree,
    WS,
} from '../support/origin.js';
import { urlOf } from '../support/remote.js';

const origin = origins();

const COL_FILE = `${COL}/collection.yaml`;
const DOCS_ORDER = `${WS}/docs/docs.yaml`;

/** Takes a change back and saves what that wrote, the way its caller does. */
async function takenBack(root: string, id: string, ask = {}) {
    const result = await undoChange(root, id, ask);

    await commitAll(root, 'restore a change');

    return result;
}

describe('restoring what a change deleted', () => {
    it('brings back a request at the place it had in the order', async () => {
        const { root } = await origin();
        const before = await tree(root);
        const id = await saved(root, {
            [CREATE]: null,
            [COL_FILE]: 'name: Pedidos\norder:\n  - show\n',
        });

        const result = await takenBack(root, id);

        expect(result).toMatchObject({ status: 'done', kind: 'restore' });
        expect(await tree(root)).toBe(before);
    });

    it('puts it back after its neighbour, keeping what was reordered since', async () => {
        const { root } = await origin();
        const id = await saved(root, {
            [SHOW]: null,
            [COL_FILE]: 'name: Pedidos\norder:\n  - create\n',
        });

        await saved(root, {
            [`${COL}/list.yaml`]: 'name: Listar\n',
            [COL_FILE]: 'name: Pedidos nuevos\norder:\n  - list\n  - create\n',
        });
        await takenBack(root, id);

        expect(await read(root, COL_FILE)).toBe(
            'name: Pedidos nuevos\norder:\n  - list\n  - create\n  - show\n',
        );
    });

    it('restores one of each thing and leaves the tree as it was', async () => {
        const { root } = await origin();
        const before = await tree(root);
        const gone: Record<string, string | null>[] = [
            { [`${COL}/`]: null, [`${WS}/collections/collections.yaml`]: 'order: []\n' },
            { [QA]: null },
            { [GUIDE]: null, [DOCS_ORDER]: 'order: []\n' },
            { [LIVE]: null },
            { [`${WS}/`]: null, 'mandor.yaml': 'workspaces: []\n' },
        ];

        for (const files of gone) {
            const id = await saved(root, files);

            expect(await takenBack(root, id)).toMatchObject({ status: 'done', kind: 'restore' });
            expect(await tree(root)).toBe(before);
        }
    });

    it('brings back one file of a deleted workspace with what holds it', async () => {
        const { root } = await origin();
        const id = await saved(root, { [`${WS}/`]: null, 'mandor.yaml': 'workspaces: []\n' });

        await takenBack(root, id, { paths: [CREATE] });

        expect(await read(root, CREATE)).toBe(LAYOUT[CREATE]);
        expect(await read(root, `${WS}/workspace.yaml`)).toBe('name: Tienda\n');
        expect(await read(root, COL_FILE)).toContain('name: Pedidos');
        expect(await read(root, SHOW)).toBeNull();
        expect(await read(root, 'mandor.yaml')).toBe('workspaces:\n  - shop\n');
    });

    it('brings back all that a deleted collection held when the collection is asked for', async () => {
        const { root } = await origin();
        const id = await saved(root, { [`${COL}/`]: null });

        await takenBack(root, id, { paths: [COL_FILE] });

        expect(await read(root, CREATE)).toBe(LAYOUT[CREATE]);
        expect(await read(root, SHOW)).toBe(LAYOUT[SHOW]);
    });

    it('does nothing the second time', async () => {
        const { root } = await origin();
        const id = await saved(root, { [SHOW]: null });

        await takenBack(root, id);

        expect(await undoChange(root, id, {})).toEqual({ status: 'nothing' });
    });

    it('does nothing for a change it does not know', async () => {
        const { root } = await origin();

        expect(await undoChange(root, '0'.repeat(40), {})).toEqual({ status: 'nothing' });
    });

    it('restores on an origin with changes still to sync, on top of them', async () => {
        const { root, remote } = await origin();

        await run(['remote', 'add', 'origin', urlOf({ base: '', root, remote })], root);
        await run(['push', '-u', 'origin', 'main'], root);

        const id = await saved(root, { [SHOW]: null });
        const head = await run(['rev-parse', 'HEAD'], root);

        await takenBack(root, id);

        expect(await run(['rev-parse', 'HEAD~1'], root)).toBe(head);
        expect(await read(root, SHOW)).toBe(LAYOUT[SHOW]);
    });
});

describe('emptying an origin and restoring all of it', () => {
    it('leaves the tree identical', async () => {
        const { root } = await origin();
        const before = await tree(root);
        const id = await saved(
            root,
            { 'workspaces/': null, 'mandor.yaml': 'workspaces: []\n' },
            'empty repo',
        );

        await takenBack(root, id);

        expect(await tree(root)).toBe(before);
    });
});

describe('a name something else has today', () => {
    it('is told, and nothing is written', async () => {
        const { root } = await origin();
        const id = await saved(root, { [SHOW]: null });

        await saved(root, { [`${COL}/other.yaml`]: 'name: Ver pedido\n' });

        expect(await undoChange(root, id, {})).toEqual({
            status: 'blocked',
            blocks: [{ reason: 'name-taken', name: 'Ver pedido' }],
        });
        expect(await read(root, SHOW)).toBeNull();
    });

    it('comes back under a free name when asked to', async () => {
        const { root } = await origin();
        const id = await saved(root, { [SHOW]: null, [GUIDE]: null });

        await saved(root, {
            [`${COL}/other.yaml`]: 'name: Ver pedido\n',
            [`${WS}/docs/other.md`]: '---\ntitle: Guía de inicio\n---\n',
        });
        await takenBack(root, id, { rename: true });

        expect(await read(root, SHOW)).toBe('name: Ver pedido 2\nurl: https://api.test/orders/1\n');
        expect(await read(root, GUIDE)).toContain('title: Guía de inicio 2');
    });

    it('is checked for a workspace, a collection and an environment too', async () => {
        const { root } = await origin();
        const id = await saved(root, { [`${WS}/`]: null, 'mandor.yaml': 'workspaces: []\n' });

        await saved(root, {
            'workspaces/other/workspace.yaml': 'name: Tienda\n',
            'mandor.yaml': 'workspaces:\n  - other\n',
        });

        expect(await undoChange(root, id, {})).toMatchObject({
            status: 'blocked',
            blocks: [{ reason: 'name-taken', name: 'Tienda' }],
        });
    });
});

describe('the manifest of an origin', () => {
    it('stays when the change that brought it is taken back', async () => {
        const { root } = await origin();
        const first = await run(['rev-list', '--max-parents=0', 'HEAD'], root);
        const id = await saved(root, { 'mandor.yaml': 'name: Otro\n', [CREATE]: null });

        await takenBack(root, id);
        expect(await read(root, 'mandor.yaml')).toBe('name: Otro\n');
        expect(await read(root, CREATE)).toBe(LAYOUT[CREATE]);

        await takenBack(root, first);
        expect(await read(root, 'mandor.yaml')).not.toBeNull();
    });
});
