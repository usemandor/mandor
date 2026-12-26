import { mkdir, readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { CHANNELS } from '@mandor/ipc';
import { workspaceToIr, type InteropFormat } from '@mandor/interop-core';
import { inTurn, writeItem } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { fixtureFormat } from '../interop/fixture-format.js';
import { idsOf, openBench, writeOf, type ExportBench } from './export-bench.js';

/** Writing again what failed, and letting go of what a dialog was shown. */
let bench: ExportBench;
/** A folder the dialog of the system answers that is not there yet: the first write fails. */
let missing: string;
let asked: number;

const perResource: InteropFormat = {
    ...fixtureFormat,
    load: () =>
        Promise.resolve({
            read: () => Promise.reject(new Error('writes only')),
            documentsOf: (data) =>
                workspaceToIr(data).operations.map((operation, index) => {
                    const path = `${String(index)}.json`;

                    return { path, of: path, document: { operation } };
                }),
            textOf: (document) => JSON.stringify(document),
        }),
};

const NOT_KEPT = { ok: false, error: { code: 'not-found' } };

async function everything(): Promise<string[]> {
    return [...(await idsOf(bench, 'message')), ...(await idsOf(bench, 'request'))];
}

function retry(): Promise<unknown> {
    return bench.ipc.call(CHANNELS.exportRetry, undefined);
}

function stop(): void {
    void bench.ipc.call(CHANNELS.exportStop, undefined);
}

function release(): void {
    void bench.ipc.call(CHANNELS.exportRelease, undefined);
}

/** An export of several documents that failed at its place, which now is there. */
async function failedOnce(): Promise<void> {
    bench.folder = missing;
    await expect(writeOf(bench, await everything())).resolves.toMatchObject({ ok: false });
    await mkdir(missing);
}

async function rename(name: string): Promise<void> {
    await inTurn(bench.dir, () =>
        writeItem(bench.dir, 'pasarela', 'pedidosentrantes/consultarpedido', {
            kind: 'request',
            name,
            tags: [],
            body: {},
        }),
    );
}

async function written(folder: string): Promise<string> {
    const files = await readdir(folder, { recursive: true, withFileTypes: true });
    const texts = await Promise.all(
        files
            .filter((entry) => entry.isFile())
            .map((entry) => readFile(join(entry.parentPath, entry.name), 'utf8')),
    );

    return texts.join('\n');
}

beforeEach(async () => {
    bench = await openBench([perResource]);
    missing = join(bench.dir, 'later');
    asked = 0;
    bench.onAsk = () => {
        asked += 1;
    };
});

afterEach(async () => {
    await bench.stop();
});

describe('writing a failed export again', () => {
    it('writes the same at the same place, asking nothing, and then keeps nothing', async () => {
        await failedOnce();
        await rename('cambiado');

        await expect(retry()).resolves.toEqual({
            ok: true,
            value: { path: join(missing, 'Pasarela') },
        });
        expect(asked).toBe(1);
        await expect(written(missing)).resolves.toContain('consultarPedido');
        await expect(retry()).resolves.toMatchObject(NOT_KEPT);
    });

    it('tells how far it is, as the first write did', async () => {
        await failedOnce();
        bench.pushed.length = 0;

        await retry();

        expect(bench.pushed.length).toBeGreaterThan(0);
    });

    it('keeps it while it goes on failing', async () => {
        bench.folder = missing;
        await writeOf(bench, await everything());

        const first = await retry();

        expect(first).toMatchObject({ ok: false, error: { code: 'fs-write' } });
        await expect(retry()).resolves.toEqual(first);
    });

    it('has nothing when nothing failed', async () => {
        await expect(retry()).resolves.toMatchObject(NOT_KEPT);
    });

    it('keeps no export of a single document: its dialog is still there', async () => {
        bench.chosen = join(missing, 'out.json');

        await expect(writeOf(bench, await idsOf(bench, 'message'))).resolves.toMatchObject({
            ok: false,
        });
        await expect(retry()).resolves.toMatchObject(NOT_KEPT);
    });

    it('forgets it when the card is discarded', async () => {
        await failedOnce();

        stop();

        await expect(retry()).resolves.toMatchObject(NOT_KEPT);
    });

    it('forgets it when another export starts, though nothing comes of that one', async () => {
        await failedOnce();
        bench.folder = null;

        await writeOf(bench, await everything());

        await expect(retry()).resolves.toMatchObject(NOT_KEPT);
    });

    it('leaves nothing when stopped, and keeps nothing', async () => {
        await failedOnce();
        bench.onPush = stop;

        await expect(retry()).resolves.toEqual({ ok: true, value: { path: null } });
        await expect(readdir(missing)).resolves.toEqual([]);
        await expect(retry()).resolves.toMatchObject(NOT_KEPT);
    });
});

describe('what a dialog was shown', () => {
    beforeEach(async () => {
        await mkdir(join(bench.dir, 'out'));
    });

    it('is written by every export until the dialog lets go of it', async () => {
        const chosen = await everything();

        await writeOf(bench, chosen);
        await rename('cambiado');
        await writeOf(bench, chosen);

        await expect(written(join(bench.dir, 'out', 'Pasarela 2'))).resolves.not.toContain(
            'cambiado',
        );

        release();
        await writeOf(bench, chosen);

        await expect(written(join(bench.dir, 'out', 'Pasarela 3'))).resolves.toContain('cambiado');
    });

    it('is let go of without touching the export under way', async () => {
        const chosen = await everything();

        bench.onPush = release;

        await expect(writeOf(bench, chosen)).resolves.toMatchObject({
            ok: true,
            value: { path: join(bench.dir, 'out', 'Pasarela') },
        });
    });
});
