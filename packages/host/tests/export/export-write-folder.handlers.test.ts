import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { CHANNELS } from '@mandor/ipc';
import type { InteropFormat } from '@mandor/interop-core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { fixtureFormat } from '../interop/fixture-format.js';
import { idsOf, openBench, type ExportBench } from './export-bench.js';

let bench: ExportBench;

/** A format that writes a file per kind of leaf, so one export carries several files. */
const severalFormat: InteropFormat = {
    ...fixtureFormat,
    id: 'several',
    load: () =>
        Promise.resolve({
            read: () => Promise.reject(new Error('writes only')),
            documentsOf: (data) => [
                { path: 'main.json', of: data.name, document: { name: data.name } },
                {
                    path: 'parts/connections.json',
                    of: 'connections',
                    document: { count: data.connections.length },
                },
            ],
            textOf: (document) => JSON.stringify(document),
        }),
};

async function writeSeveral(ids: string[]): Promise<unknown> {
    return bench.ipc.call(CHANNELS.exportWrite, {
        workspaceId: 'pasarela',
        format: 'several',
        scope: 'workspace',
        chosen: ids,
    });
}

beforeEach(async () => {
    bench = await openBench([fixtureFormat, severalFormat]);
});

afterEach(async () => {
    await bench.stop();
});

describe('writing several files', () => {
    it('asks for a folder, not for a name, and makes the export its own folder inside it', async () => {
        const folder = join(bench.dir, 'out');

        await mkdir(folder);
        bench.folder = folder;

        const answer = await writeSeveral(await idsOf(bench, 'connection'));
        const own = join(folder, 'Pasarela');

        expect(answer).toEqual({ ok: true, value: { path: own } });
        expect(bench.suggested).toEqual([]);
        await expect(readFile(join(own, 'main.json'), 'utf8')).resolves.toBe('{"name":"Pasarela"}');
        await expect(readFile(join(own, 'parts', 'connections.json'), 'utf8')).resolves.toBe(
            '{"count":1}',
        );
    });

    it('makes a second folder when it exports to the same place again', async () => {
        const folder = join(bench.dir, 'out');
        const chosen = await idsOf(bench, 'connection');

        await mkdir(folder);
        bench.folder = folder;
        await writeSeveral(chosen);

        const answer = await writeSeveral(chosen);

        expect(answer).toEqual({ ok: true, value: { path: join(folder, 'Pasarela 2') } });
        await expect(readdir(folder)).resolves.toEqual(['Pasarela', 'Pasarela 2']);
    });

    it('leaves nothing when the app is closed while it asks where', async () => {
        const folder = join(bench.dir, 'out');
        const chosen = await idsOf(bench, 'connection');

        await mkdir(folder);
        bench.folder = folder;

        const answer = writeSeveral(chosen);

        bench.dispose();

        await expect(answer).resolves.toEqual({ ok: true, value: { path: null } });
        await expect(readdir(folder)).resolves.toEqual([]);
    });

    it('writes nothing and says so when the user closed the folder dialog', async () => {
        bench.folder = null;

        const answer = await writeSeveral(await idsOf(bench, 'connection'));

        expect(answer).toEqual({ ok: true, value: { path: null } });
    });

    it('answers that it could not save when the folder cannot be written', async () => {
        // A file where a folder should be: nothing can be made inside it.
        await writeFile(join(bench.dir, 'blocker'), '', 'utf8');
        bench.folder = join(bench.dir, 'blocker', 'inside');

        const answer = await writeSeveral(await idsOf(bench, 'connection'));

        expect(answer).toMatchObject({ ok: false, error: { code: 'fs-write' } });
    });
});
