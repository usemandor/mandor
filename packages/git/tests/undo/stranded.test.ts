import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { run } from '../../src/git/run.js';
import { commitAll } from '../../src/repo/commit-all.js';
import { undoChange } from '../../src/undo/undo-change.js';
import { createRepo, removeRepo } from '../support/repo.js';
import { origins, read, saved, tree, WS } from '../support/origin.js';

const origin = origins();

const PAY = `${WS}/collections/pay`;
const DOCS = `${WS}/docs/api`;
const OTHER = 'workspaces/blog';

const CASES = [
    {
        what: 'a collection that a request was added to',
        made: { [`${PAY}/collection.yaml`]: 'name: Pagos\n' },
        later: { [`${PAY}/charge.yaml`]: 'name: Cobrar\n' },
        name: 'Pagos',
    },
    {
        what: 'a folder that a request was added to',
        made: {
            [`${PAY}/collection.yaml`]: 'name: Pagos\n',
            [`${PAY}/v2/folder.yaml`]: 'name: V2\n',
        },
        later: { [`${PAY}/v2/charge.yaml`]: 'name: Cobrar\n' },
        name: 'V2',
    },
    {
        what: 'a workspace that an environment was added to',
        made: { [`${OTHER}/workspace.yaml`]: 'name: Blog\n' },
        later: { [`${OTHER}/environments/qa.yaml`]: 'name: QA\n' },
        name: 'Blog',
    },
    {
        what: 'a folder of docs that a doc was added to',
        made: { [`${DOCS}/folder.yaml`]: 'name: api\n' },
        later: { [`${DOCS}/errors.md`]: '# Errors\n' },
        name: 'api',
    },
];

describe('reverting the change that made something', () => {
    it.each(CASES)('writes nothing for $what', async ({ made, later, name }) => {
        const { root } = await origin();
        const id = await saved(root, made);

        await saved(root, later);

        const before = await tree(root);

        // What holds the folder that cannot leave cannot leave either, and is named too.
        expect(await undoChange(root, id, {})).toMatchObject({
            status: 'blocked',
            blocks: expect.arrayContaining([{ reason: 'changed-since', name }]) as unknown,
        });
        await commitAll(root, 'nothing');
        expect(await tree(root)).toBe(before);
    });

    it('counts what is inside and not saved yet', async () => {
        const { root } = await origin();
        const id = await saved(root, { [`${PAY}/collection.yaml`]: 'name: Pagos\n' });

        await writeFile(join(root, `${PAY}/draft.yaml`), 'name: Borrador\n');

        expect(await undoChange(root, id, {})).toMatchObject({ status: 'blocked' });
        expect(await read(root, `${PAY}/collection.yaml`)).toBe('name: Pagos\n');
    });

    it('takes a thing that holds nothing else', async () => {
        const { root } = await origin();
        const before = await tree(root);
        const id = await saved(root, {
            [`${PAY}/collection.yaml`]: 'name: Pagos\n',
            [`${PAY}/charge.yaml`]: 'name: Cobrar\n',
        });

        expect(await undoChange(root, id, {})).toMatchObject({ status: 'done' });
        await commitAll(root, 'revert');
        expect(await tree(root)).toBe(before);
    });
});

describe('reverting the first change of an origin', () => {
    it('leaves no list of a workspace that is gone', async () => {
        const repo = await createRepo();
        const { root } = repo;

        await run(['init', '-b', 'main'], root);

        const id = await saved(root, {
            'mandor.yaml': 'workspaces:\n  - shop\n',
            [`${WS}/workspace.yaml`]: 'name: Tienda\n',
            [`${WS}/collections/collections.yaml`]: 'order: []\n',
            [`${WS}/docs/docs.yaml`]: 'order: []\n',
        });

        expect(await undoChange(root, id, {})).toMatchObject({ status: 'done' });
        expect(await read(root, `${WS}/collections/collections.yaml`)).toBeNull();
        expect(await read(root, `${WS}/docs/docs.yaml`)).toBeNull();
        expect(await read(root, `${WS}/workspace.yaml`)).toBeNull();
        await removeRepo(repo);
    });
});
