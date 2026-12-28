import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { readFileText, turnOver } from '@mandor/store-fs';
import { describe, expect, it } from 'vitest';

import { restoreDeleted } from '../../src/changes/undo-in-turn.js';
import { flushAllCommits } from '../../src/repo/commit-scheduler.js';
import { commitCount, dirtyFiles, lastFiles, lastSubject } from '../support/repo-history.js';
import { CHANNELS, MODELS, modelsOnScreen } from './model-workspace.js';

const screen = modelsOnScreen();
const ORDER = '{"type": "object"}';
const CALL = '{"$ref": "Order"}';
const ITEM = 'workspaces/api-de-pagos/collections/shop/create.yaml';

async function made(name: string, schema = ORDER, folder = ''): Promise<void> {
    await screen.call(CHANNELS.modelCreate, { name, schema, folder });
    await turnOver(screen.root);
}

function file(path: string): Promise<string> {
    return readFileText(join(screen.root, path));
}

/** A request written by hand that calls the model `Order`. */
async function caller(): Promise<void> {
    const at = join(screen.root, 'workspaces/api-de-pagos/collections/shop');

    await mkdir(at, { recursive: true });
    await writeFile(join(at, 'create.yaml'), `name: Create order\nbodySchema: '${CALL}'\n`);
}

// What one model says and takes goes through model-edit.handlers, which reads with model-read,
// and every pathspec through model-places.
describe('a model made from the window', () => {
    it('is read back with where it is, and is in the history under its name', async () => {
        await expect(
            screen.call(CHANNELS.modelCreate, {
                name: 'Order',
                description: 'A purchase',
                schema: ORDER,
            }),
        ).resolves.toEqual({ ok: true, value: 'Order' });
        await turnOver(screen.root);

        await expect(screen.call(CHANNELS.modelRead, { name: 'Order' })).resolves.toEqual({
            ok: true,
            value: { name: 'Order', folder: '', description: 'A purchase', schema: ORDER },
        });
        await expect(lastSubject(screen.root)).resolves.toBe('create model Order');
        await expect(dirtyFiles(screen.root)).resolves.toEqual([]);
    });

    it('is refused under a name somebody has, a wrong one, or a folder that is gone', async () => {
        await made('Order');

        await expect(screen.call(CHANNELS.modelCreate, { name: 'order' })).resolves.toMatchObject({
            ok: false,
            error: { code: 'name-taken' },
        });
        await expect(screen.call(CHANNELS.modelCreate, { name: '../x' })).resolves.toMatchObject({
            ok: false,
            error: { code: 'bad-request' },
        });

        const lost = await screen.call(CHANNELS.modelCreate, { name: 'Cart', folder: 'gone' });

        expect(lost).toMatchObject({ ok: false, error: { code: 'not-found' } });
        expect(JSON.stringify(lost)).not.toContain('workspaces');
    });
});

describe('a model changed from the window', () => {
    it('is written once the typing calms, over what was read', async () => {
        await made('Order');
        await screen.call(CHANNELS.modelRead, { name: 'Order' });

        await screen.call(CHANNELS.modelWrite, { name: 'Order', schema: '{"type": "array"}' });
        await flushAllCommits();

        await expect(lastSubject(screen.root)).resolves.toBe('update model Order');
        await expect(file(`${MODELS}/Order.model.yaml`)).resolves.toContain('array');
    });

    it('goes back to what was last committed', async () => {
        await made('Order');
        await screen.call(CHANNELS.modelWrite, { name: 'Order', schema: '{"type": "array"}' });

        await expect(screen.call(CHANNELS.modelRevert, { name: 'Order' })).resolves.toEqual({
            ok: true,
            value: { name: 'Order', folder: '', schema: ORDER },
        });
    });

    it('says it is not there any more, with no path', async () => {
        const answers = await Promise.all([
            screen.call(CHANNELS.modelRead, { name: 'Gone' }),
            screen.call(CHANNELS.modelWrite, { name: 'Gone', schema: '{}' }),
            screen.call(CHANNELS.modelRename, { name: 'Gone', to: 'Other' }),
            screen.call(CHANNELS.modelDelete, { name: 'Gone' }),
        ]);

        expect(answers).toEqual(
            answers.map(() => ({
                ok: false,
                error: { code: 'not-found', message: 'The model is not there' },
            })),
        );
    });
});

describe('a model renamed from the window', () => {
    it('answers what changed and commits every caller with it', async () => {
        await made('Order');
        await made('Cart', `{"items": ${CALL}}`);
        await caller();

        await expect(
            screen.call(CHANNELS.modelRename, { name: 'Order', to: 'Purchase' }),
        ).resolves.toEqual({ ok: true, value: { renamed: 2, review: [] } });
        await turnOver(screen.root);

        await expect(lastSubject(screen.root)).resolves.toBe('rename model Purchase');
        await expect(lastFiles(screen.root)).resolves.toContain(ITEM);
        await expect(file(ITEM)).resolves.toContain('Purchase');
        await expect(dirtyFiles(screen.root)).resolves.toEqual([]);
    });

    it('is refused under a name somebody has and nothing is committed', async () => {
        await made('Order');
        await made('Cart');
        const commits = await commitCount(screen.root);

        await expect(
            screen.call(CHANNELS.modelRename, { name: 'Order', to: 'Cart' }),
        ).resolves.toMatchObject({ ok: false, error: { code: 'name-taken' } });
        await expect(commitCount(screen.root)).resolves.toBe(commits);
    });
});

describe('what a window asks about models as a whole', () => {
    it('says where one is used and gives every schema by its name', async () => {
        await made('Order');
        await made('Cart', `{"items": ${CALL}}`);

        await expect(screen.call(CHANNELS.modelUses, { names: ['Order'] })).resolves.toEqual({
            ok: true,
            value: [
                {
                    entity: { area: 'model', workspaceId: 'api-de-pagos', name: 'Cart' },
                    name: expect.any(String) as unknown,
                    at: expect.any(Array) as unknown,
                    rewritten: true,
                },
            ],
        });

        const schemas = await screen.call(CHANNELS.modelSchemas);

        expect(schemas).toEqual({
            ok: true,
            value: expect.arrayContaining([
                { name: 'Order', schema: ORDER },
                { name: 'Cart', schema: `{"items": ${CALL}}` },
            ]) as unknown,
        });
    });

    it('deletes one in use, and leaves who calls it as it was', async () => {
        await made('Order');
        await made('Cart', `{"items": ${CALL}}`);

        await expect(screen.call(CHANNELS.modelDelete, { name: 'Order' })).resolves.toEqual({
            ok: true,
            value: {},
        });
        await turnOver(screen.root);

        await expect(lastSubject(screen.root)).resolves.toBe('delete model Order');
        await expect(file(`${MODELS}/Cart.model.yaml`)).resolves.toContain('Order');
        await expect(dirtyFiles(screen.root)).resolves.toEqual([]);
    });

    it('brings a deleted one back with what it said, from the «Undo» of the notice', async () => {
        const gone = { area: 'model' as const, workspaceId: 'api-de-pagos', name: 'Order' };

        await made('Order');
        await screen.call(CHANNELS.modelDelete, { name: 'Order' });

        await expect(restoreDeleted(screen.root, [gone], undefined)).resolves.toMatchObject({
            status: 'done',
        });
        await turnOver(screen.root);
        await expect(file(`${MODELS}/Order.model.yaml`)).resolves.toContain('"type": "object"');
        await expect(screen.call(CHANNELS.modelRead, { name: 'Order' })).resolves.toMatchObject({
            ok: true,
        });
        await expect(dirtyFiles(screen.root)).resolves.toEqual([]);
    });
});
