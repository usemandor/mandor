// Reaches `response.handlers`, `response-edit.handlers`, `response-calls.handlers` and
// `calling-entities`.

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { turnOver } from '@mandor/store-fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { flushAllCommits } from '../../src/repo/commit-scheduler.js';
import { CHANNELS, modelsOnScreen } from '../named-model/model-workspace.js';
import { lastSubject } from '../support/repo-history.js';

const { announceImport, unwatched } = vi.hoisted(() => ({
    announceImport: vi.fn(),
    unwatched: vi.fn((_root: string, work: () => Promise<unknown>) => work()),
}));

vi.mock('../../src/origin/origin-runtime.js', () => ({ announceImport, unwatched }));

const screen = modelsOnScreen();
const workspaceId = 'api-de-pagos';
const CREATE = 'kind: request\nname: Create\nmethod: POST\n';

function shop(file: string): string {
    return join(screen.root, 'workspaces/api-de-pagos/collections/shop', file);
}

function request(): Promise<string> {
    return readFile(shop('create.yaml'), 'utf8');
}

async function said(): Promise<string | undefined> {
    await flushAllCommits();
    await turnOver(screen.root);

    return lastSubject(screen.root);
}

const CALLING = { area: 'collections', workspaceId, path: 'shop/create' };

beforeEach(async () => {
    await mkdir(shop(''), { recursive: true });
    await writeFile(shop('collection.yaml'), 'name: Shop\n');
    await writeFile(shop('create.yaml'), CREATE);
    await screen.call(CHANNELS.responseCreate, { name: 'NotFound', status: '404' });
    await turnOver(screen.root);
    announceImport.mockClear();
    unwatched.mockClear();
});

describe('a shared response as the window changes it', () => {
    it('is made with what it answers, and said in the history', async () => {
        await expect(screen.call(CHANNELS.responseRead, { name: 'NotFound' })).resolves.toEqual({
            ok: true,
            value: { name: 'NotFound', folder: '', status: '404', contentType: '', body: '' },
        });
        await expect(said()).resolves.toBe('create response NotFound');
    });

    it('takes what is written over it, and has the requests that call it read again', async () => {
        await screen.call(CHANNELS.responseAdd, { name: 'NotFound', under: 'shop' });
        announceImport.mockClear();

        await screen.call(CHANNELS.responseWrite, { name: 'NotFound', body: '{"a": 1}' });

        await expect(
            screen.call(CHANNELS.responseRead, { name: 'NotFound' }),
        ).resolves.toMatchObject({ value: { status: '404', body: '{"a": 1}' } });
        expect(announceImport).toHaveBeenCalledWith(screen.root, [CALLING]);
        await expect(said()).resolves.toBe('update response NotFound');
    });

    it('is called by the requests under a place, and taken back off them', async () => {
        const added = await screen.call(CHANNELS.responseAdd, { name: 'NotFound', under: 'shop' });

        expect(added).toEqual({ ok: true, value: { paths: ['shop/create'], had: 0 } });
        expect(await request()).toContain('- $ref: NotFound');
        expect(announceImport).toHaveBeenCalledWith(screen.root, [CALLING]);

        await screen.call(CHANNELS.responseRemove, { name: 'NotFound', paths: ['shop/create'] });

        expect(await request()).toBe(CREATE);
    });

    it('writes the many requests with their watch closed, both ways', async () => {
        await screen.call(CHANNELS.responseAdd, { name: 'NotFound', under: 'shop' });
        await screen.call(CHANNELS.responseRemove, { name: 'NotFound', paths: ['shop/create'] });

        expect(unwatched.mock.calls.map(([root]) => root)).toEqual([screen.root, screen.root]);
    });

    it('takes a new name everywhere it is called', async () => {
        await screen.call(CHANNELS.responseAdd, { name: 'NotFound', under: 'shop' });
        announceImport.mockClear();

        await expect(
            screen.call(CHANNELS.responseRename, { name: 'NotFound', to: 'Missing' }),
        ).resolves.toMatchObject({ ok: true, value: { renamed: 1 } });

        expect(await request()).toContain('- $ref: Missing');
        expect(announceImport).toHaveBeenCalledWith(screen.root, expect.arrayContaining([CALLING]));
        await expect(said()).resolves.toBe('rename response Missing');
    });

    it('says which requests use it', async () => {
        await screen.call(CHANNELS.responseAdd, { name: 'NotFound', under: 'shop' });

        await expect(
            screen.call(CHANNELS.responseUses, { names: ['NotFound'] }),
        ).resolves.toMatchObject({ ok: true, value: [{ name: 'Create', entity: CALLING }] });
    });

    it('moves into a folder of models as a response', async () => {
        await screen.call(CHANNELS.modelCreateFolder, { parent: '', id: 'errors', name: 'Errors' });

        await expect(
            screen.call(CHANNELS.modelMove, {
                from: 'NotFound.response.yaml',
                parent: 'errors',
                before: null,
            }),
        ).resolves.toMatchObject({ ok: true });
        await expect(said()).resolves.toBe('move response NotFound to Errors');
    });

    it('has the requests that called it read again once deleted', async () => {
        await screen.call(CHANNELS.responseAdd, { name: 'NotFound', under: 'shop' });
        announceImport.mockClear();

        await screen.call(CHANNELS.responseDelete, { name: 'NotFound' });

        expect(announceImport).toHaveBeenCalledWith(screen.root, [CALLING]);
    });

    it('is deleted, and then is not there', async () => {
        await screen.call(CHANNELS.responseDelete, { name: 'NotFound' });

        await expect(
            screen.call(CHANNELS.responseRead, { name: 'NotFound' }),
        ).resolves.toMatchObject({ ok: false, error: { code: 'not-found' } });
        await expect(said()).resolves.toBe('delete response NotFound');
    });
});
