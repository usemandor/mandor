import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { closeRepo, openRepo, spyIpc, type IpcSpy } from '@mandor/host/testing';
import { CHANNELS } from '@mandor/ipc';
import { localFileSource } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { registerBodyFilesHandlers } from '../../../../src/main/body-files/body-files.handlers.js';

const PLACE = { workspaceId: 'payments', itemPath: 'shop/upload' };

let root: string;
let outside: string;
let chosen: string[] | null;
let ipc: IpcSpy;
let dispose: () => void;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-body-files-'));
    outside = await mkdtemp(join(tmpdir(), 'mandor-desktop-'));
    await mkdir(join(root, 'workspaces', 'payments'), { recursive: true });
    await writeFile(join(outside, 'rows.csv'), 'a,b\n');
    await writeFile(join(outside, 'logo.png'), 'png');
    chosen = [join(outside, 'rows.csv'), join(outside, 'logo.png')];
    ipc = spyIpc();
    dispose = registerBodyFilesHandlers(ipc, { choose: () => Promise.resolve(chosen) });
    openRepo(root);
});

afterEach(async () => {
    dispose();
    closeRepo();
    await rm(root, { recursive: true, maxRetries: 10, force: true });
    await rm(outside, { recursive: true, maxRetries: 10, force: true });
});

type Picked = { ok: true; value: { files: { id: string; name: string }[] } };

async function pick(multiple: boolean, id?: string): Promise<Picked['value']['files']> {
    const asked = { ...PLACE, multiple, ...(id !== undefined && { id }) };
    const answer = (await ipc.call(CHANNELS.bodyFilesPick, asked)) as Picked;

    return answer.value.files;
}

function check(ids: string[], paths: string[] = []) {
    return ipc.call(CHANNELS.bodyFilesCheck, { ...PLACE, ids, paths });
}

/** The check of `absent-files` is read here through its channel. */
describe('the files a body sends', () => {
    it('answers an id and a name for each file chosen, never where it is', async () => {
        const answer = await ipc.call(CHANNELS.bodyFilesPick, { ...PLACE, multiple: true });

        expect(JSON.stringify(answer)).not.toContain('mandor-desktop-');

        const files = (answer as Picked).value.files;

        expect(files.map(({ name }) => name)).toEqual(['rows.csv', 'logo.png']);
        await expect(localFileSource(root, PLACE, files[0]?.id ?? '')).resolves.toBe(
            join(outside, 'rows.csv'),
        );
    });

    it('takes one file where one is asked, and none when the dialog is closed', async () => {
        await expect(pick(false)).resolves.toHaveLength(1);

        chosen = null;

        await expect(pick(true)).resolves.toEqual([]);
    });

    it('chooses for the field that asks, taking the place of what it had', async () => {
        const files = await pick(true, 'field-1');

        expect(files.map(({ id }) => id)).toEqual([
            'field-1',
            expect.not.stringMatching('field-1'),
        ]);

        chosen = [join(outside, 'logo.png')];
        await pick(false, 'field-1');

        await expect(localFileSource(root, PLACE, 'field-1')).resolves.toBe(
            join(outside, 'logo.png'),
        );
    });

    it('forgets the file of a field on this computer', async () => {
        await pick(false, 'field-1');
        await expect(
            ipc.call(CHANNELS.bodyFilesForget, { ...PLACE, id: 'field-1' }),
        ).resolves.toEqual({ ok: true, value: {} });

        await expect(localFileSource(root, PLACE, 'field-1')).resolves.toBeNull();
    });

    it('says what was chosen here, and which of it is not where it was', async () => {
        const [rows, logo] = await pick(true);
        const [first, second] = [rows?.id ?? '', logo?.id ?? ''];

        await rm(join(outside, 'rows.csv'));
        await mkdir(join(root, 'data'));
        await writeFile(join(root, 'data', 'here.txt'), 'x');

        await expect(
            check(
                [first, second, 'of-another-computer'],
                ['data/here.txt', 'data/gone.txt', '../outside.txt', 'data/{{name}}.txt'],
            ),
        ).resolves.toEqual({
            ok: true,
            value: {
                chosen: [
                    { id: first, name: 'rows.csv' },
                    { id: second, name: 'logo.png' },
                ],
                absent: [first, 'data/gone.txt', '../outside.txt'],
            },
        });
    });

    it('removes its three channels once undone', () => {
        dispose();

        expect(ipc.registered()).toEqual([]);
    });
});
