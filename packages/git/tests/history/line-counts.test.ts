import { describe, expect, it } from 'vitest';

import { run } from '../../src/git/run.js';
import { lineCounts } from '../../src/history/line-counts.js';
import { committed, CREATE, origins, saved, SHOW, WS } from '../support/origin.js';
import { createRepo, removeRepo } from '../support/repo.js';

const origin = origins();

describe('the lines each file of a change gained and lost', () => {
    it('counts each file of the work and no other', async () => {
        const { root } = await origin();
        const id = await committed(root, {
            [CREATE]: 'name: Crear pedido\n',
            [SHOW]: null,
            'README.md': 'a\nb\n',
        });

        const countOf = await lineCounts(root, id);

        expect([CREATE, SHOW, 'README.md'].map(countOf)).toEqual([
            { added: 0, removed: 2 },
            { added: 0, removed: 2 },
            { added: 0, removed: 0 },
        ]);
    });

    it('counts no line of a binary file', async () => {
        const { root } = await origin();
        const path = `${WS}/docs/logo.png`;
        const id = await saved(root, { [path]: '\0\u0001\u0002\n\0' });

        expect((await lineCounts(root, id))(path)).toEqual({ added: 0, removed: 0 });
    });

    it('counts the first change too when the person hides the changes of a first commit', async () => {
        const repo = await createRepo();

        await run(['init', '-b', 'main'], repo.root);

        const first = await saved(repo.root, { [CREATE]: 'name: Crear\n' });

        await run(['config', 'log.showRoot', 'false'], repo.root);

        expect((await lineCounts(repo.root, first))(CREATE)).toEqual({ added: 1, removed: 0 });
        await removeRepo(repo);
    });
});
