import { describe, expect, it } from 'vitest';

import { run } from '../../src/git/run.js';
import { unsyncedChanges } from '../../src/history/unsynced-changes.js';
import { committed, origins, saved, SHOW } from '../support/origin.js';
import { urlOf } from '../support/remote.js';
import { createRepo, removeRepo, type Repo } from '../support/repo.js';

const origin = origins();

function addRemote({ root, remote }: Pick<Repo, 'root' | 'remote'>): Promise<string> {
    return run(['remote', 'add', 'origin', urlOf({ base: '', root, remote })], root);
}

describe('the changes still to reach the origin', () => {
    it('is null for a repo that syncs with none, or has no change yet', async () => {
        const { root } = await origin();
        const empty = await createRepo();

        await run(['init', '-b', 'main'], empty.root);
        await addRemote(empty);

        expect(await unsyncedChanges(root)).toBeNull();
        expect(await unsyncedChanges(empty.root)).toBeNull();
        await removeRepo(empty);
    });

    it('is every change of the work while nothing was ever sent', async () => {
        const repo = await origin();
        const id = await saved(repo.root, { [SHOW]: null });

        await addRemote(repo);

        expect((await unsyncedChanges(repo.root))?.has(id)).toBe(true);
        expect((await unsyncedChanges(repo.root))?.size).toBe(2);
    });

    it('is only what was saved since, without what is no work of a person', async () => {
        const repo = await origin();

        await addRemote(repo);
        await run(['push', '-q', '-u', 'origin', 'main'], repo.root);

        expect(await unsyncedChanges(repo.root)).toEqual(new Set());

        await committed(repo.root, { '.gitignore': 'x\n' });

        const id = await saved(repo.root, { [SHOW]: null });

        expect(await unsyncedChanges(repo.root)).toEqual(new Set([id]));
    });
});
