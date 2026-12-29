import { describe, expect, it } from 'vitest';

import { run } from '../../src/git/run.js';
import { listChanges } from '../../src/history/list-changes.js';
import { COL, CREATE, GUIDE, origins, QA, read, saved, SHOW, WS } from '../support/origin.js';
import { urlOf } from '../support/remote.js';

const origin = origins();

const ALL = { show: 'all', query: '', limit: 20 } as const;

async function newest(root: string) {
    const [change] = (await listChanges(root, { ...ALL, limit: 1 })).changes;

    return change;
}

describe('the titles of the changes', () => {
    it('names the one thing created, edited, renamed or deleted', async () => {
        const { root } = await origin();

        await saved(root, { [QA]: 'name: Preproducción\nvariables: []\n' });
        expect((await newest(root))?.title).toMatchObject({
            verb: 'rename',
            what: 'environment',
            from: 'QA',
            name: 'Preproducción',
        });

        await saved(root, { [CREATE]: 'name: Crear pedido\nurl: https://api.test/v2\n' });
        expect((await newest(root))?.title).toMatchObject({ verb: 'edit', what: 'request' });

        await saved(root, { [`${WS}/`]: null, 'mandor.yaml': 'workspaces: []\n' }, 'x');
        expect((await newest(root))?.title).toMatchObject({
            verb: 'delete',
            what: 'workspace',
            name: 'Tienda',
            count: 1,
        });
    });

    it('counts several of one kind, and each kind of a change that wrote more than one', async () => {
        const { root } = await origin();

        await saved(root, {
            [CREATE]: 'name: Crear pedido\nurl: https://api.test/v3\n',
            [GUIDE]: '---\ntitle: Guía de inicio\n---\n\nAdiós\n',
        });
        expect((await newest(root))?.title).toMatchObject({
            verb: 'edit',
            what: 'request',
            count: 1,
            also: { what: 'doc', count: 1 },
        });

        await saved(root, {
            [CREATE]: null,
            [SHOW]: null,
            [`${COL}/collection.yaml`]: 'name: Pedidos\norder: []\n',
        });
        expect((await newest(root))?.title).toMatchObject({
            verb: 'delete',
            what: 'request',
            name: '',
            count: 2,
        });
    });

    it('reads a move, a reorder and an emptying', async () => {
        const { root } = await origin();
        const text = await read(root, SHOW);

        await saved(root, { [SHOW]: null, [`${COL}/done/show.yaml`]: text });
        expect((await newest(root))?.title).toMatchObject({ verb: 'move', what: 'request' });

        await saved(root, { [`${WS}/docs/docs.yaml`]: 'order: []\n' });
        expect((await newest(root))?.title).toMatchObject({ verb: 'edit', what: 'order' });

        await saved(root, { [`${WS}/`]: null, 'mandor.yaml': 'workspaces: []\n' }, 'empty repo');
        expect((await newest(root))?.title).toMatchObject({ verb: 'empty', what: null });
    });

    it('reads mixed verbs as a number of files and marks a change that took another back', async () => {
        const { root } = await origin();

        await saved(root, { [CREATE]: null, [QA]: 'name: QA\nvariables: []\n' });
        expect((await newest(root))?.title).toMatchObject({
            verb: 'mixed',
            what: 'request',
            count: 1,
            also: { what: 'environment', count: 1 },
        });

        await saved(
            root,
            { [CREATE]: 'name: Otra\n' },
            'restore a change\n\nMandor-Undoes: restore ab12',
        );
        expect((await newest(root))?.title).toMatchObject({ undoes: 'restore', name: 'Otra' });
    });
});

describe('listing the changes of an origin', () => {
    it('tells the changes signed with the identity of this machine apart', async () => {
        const { root } = await origin();

        await saved(root, { [`${WS}/workspace.yaml`]: 'name: Otra\n' });

        expect((await newest(root))?.mine).toBe(true);

        await run(['commit', '-q', '--amend', '--no-edit', '--author=Ana <ana@test>'], root);
        await run(['config', 'user.email', 'me@test'], root);

        expect((await newest(root))?.mine).toBe(false);
    });

    it('pages from the change the first page started at, whatever is saved meanwhile', async () => {
        const { root } = await origin();

        for (const at of [1, 2, 3]) {
            await saved(root, {
                [CREATE]: `name: Crear pedido\nurl: https://api.test/${String(at)}\n`,
            });
        }

        const first = await listChanges(root, { ...ALL, limit: 2 });

        await saved(root, { [SHOW]: null });

        const second = await listChanges(root, { ...ALL, limit: 2, from: first.next ?? undefined });

        expect(first.changes).toHaveLength(2);
        expect(second.changes).toHaveLength(2);
        expect(second.changes.map((change) => change.id)).not.toContain(first.changes[1]?.id);
        expect(second.next).not.toBeNull();

        const last = await listChanges(root, { ...ALL, from: second.next ?? undefined });

        expect(last).toMatchObject({ changes: [], next: null });
    });

    it('keeps the deletions, the own changes or the ones that hold some words', async () => {
        const { root } = await origin();

        await run(['config', 'user.email', 'me@test.dev'], root);
        await saved(root, { [SHOW]: null });
        await saved(root, { [QA]: 'name: Catálogo\nvariables: []\n' });
        await run(['config', 'user.email', 'other@test.dev'], root);

        const deleted = await listChanges(root, { ...ALL, show: 'deleted' });
        const mine = await listChanges(root, { ...ALL, show: 'mine' });
        const found = await listChanges(root, { ...ALL, query: 'catalogo' });
        const byName = await listChanges(root, { ...ALL, query: 'ver pedido' });

        expect(deleted.changes.map((change) => change.title.name)).toEqual(['Ver pedido']);
        expect(mine.changes).toEqual([]);
        expect(found.changes).toHaveLength(1);
        expect(byName.changes).toHaveLength(2);
    });

    it('takes the email Mandor signs with when none is set', async () => {
        const { root } = await origin();

        await run(['config', '--unset', 'user.email'], root);

        expect((await listChanges(root, { ...ALL, show: 'mine' })).changes).not.toEqual([]);
    });

    it('says nothing is left to sync for an origin that syncs with none', async () => {
        const { root } = await origin();

        const listed = await listChanges(root, ALL);

        expect(listed.pending).toBeNull();
        expect(listed.changes.every((change) => !change.unsynced)).toBe(true);
    });

    it('marks what has not reached the origin', async () => {
        const { root, remote } = await origin();

        await run(['remote', 'add', 'origin', urlOf({ base: '', root, remote })], root);

        expect((await listChanges(root, ALL)).pending).toBe(1);

        await run(['push', '-u', 'origin', 'main'], root);
        await saved(root, { [SHOW]: null });

        const listed = await listChanges(root, ALL);

        expect(listed.pending).toBe(1);
        expect(listed.changes.map((change) => change.unsynced)).toEqual([true, false]);
    });

    it('answers an empty list for a repo with no changes', async () => {
        const { base } = await origin();

        await run(['init', '-b', 'main', 'bare-work'], base);
        await run(['remote', 'add', 'origin', 'x'], `${base}/bare-work`);

        expect(await listChanges(`${base}/bare-work`, ALL)).toEqual({
            changes: [],
            next: null,
            pending: null,
        });
    });
});

describe('the files an origin keeps about itself', () => {
    it('are no change of the history when nothing else was saved with them', async () => {
        const { root } = await origin();

        await saved(root, { 'mandor.yaml': 'name: Otro\n' }, 'init repo');

        const listed = await listChanges(root, ALL);

        expect(listed.changes.map((change) => change.title.name)).not.toContain('Otro');
        expect((await newest(root))?.title).toMatchObject({ verb: 'create' });
    });
});
