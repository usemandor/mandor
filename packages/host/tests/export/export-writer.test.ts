import { readdirSync } from 'node:fs';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { CHANNELS } from '@mandor/ipc';
import { workspaceToIr, type FormatFile, type InteropFormat } from '@mandor/interop-core';
import { inTurn, writeItem } from '@mandor/store-fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { setActiveOrigin } from '../../src/origin/active-origin.js';
import { fixtureFormat } from '../interop/fixture-format.js';
import { idsOf, openBench, writeOf, writeRequestsLike, type ExportBench } from './export-bench.js';

/** The handlers as `export-writer` and `export-build` run them: a file per resource. */
let bench: ExportBench;
let folder: string;
/** Runs on each file turned into text, so a test acts in the middle of a write. */
let onText: (path: string) => void;
/** What the format adds to the files of the workspace. */
let extra: FormatFile[];

const perResource: InteropFormat = {
    ...fixtureFormat,
    load: () =>
        Promise.resolve({
            read: () => Promise.reject(new Error('writes only')),
            documentsOf: (data) => {
                const files = workspaceToIr(data).operations.map((operation, index) => {
                    const path = `${String(index)}.json`;

                    return { path, of: path, document: { path, operation } };
                });

                return [...files, ...extra];
            },
            textOf: (document) => {
                onText(String(document['path']));

                return JSON.stringify(document);
            },
        }),
};

const STOPPED = { ok: true, value: { path: null } };

async function everything(): Promise<string[]> {
    return [
        ...(await idsOf(bench, 'connection')),
        ...(await idsOf(bench, 'message')),
        ...(await idsOf(bench, 'request')),
    ];
}

function stop(): void {
    void bench.ipc.call(CHANNELS.exportStop, undefined);
}

async function writeRequest(id: string, name: string): Promise<void> {
    await writeItem(bench.dir, 'pasarela', `pedidosentrantes/${id}`, {
        kind: 'request',
        name,
        tags: [],
        body: {},
    });
}

async function written(path: string): Promise<string> {
    const files = await readdir(path, { recursive: true, withFileTypes: true });
    const texts = await Promise.all(
        files
            .filter((entry) => entry.isFile())
            .map((entry) => readFile(join(entry.parentPath, entry.name), 'utf8')),
    );

    return texts.join('\n');
}

beforeEach(async () => {
    bench = await openBench([perResource]);
    folder = join(bench.dir, 'out');
    bench.folder = folder;
    onText = () => undefined;
    extra = [];
    await mkdir(folder);
});

afterEach(async () => {
    await bench.stop();
});

describe('the progress of a write', () => {
    it('lists every document, waiting, before anything is on disk', async () => {
        const chosen = await everything();
        let atFirstPush: string[] | undefined;

        // Read within the push itself: one that answers later can find a file already written.
        bench.onPush = () => {
            atFirstPush ??= readdirSync(folder);
        };

        await writeOf(bench, chosen);

        const [first] = bench.pushed as { documents: { state: string }[] }[];

        expect(first?.documents.length).toBeGreaterThan(1);
        expect(new Set(first?.documents.map(({ state }) => state))).toEqual(new Set(['waiting']));
        expect(atFirstPush).toEqual([]);
    });
});

describe('one export at a time', () => {
    it('refuses a second one while the first runs, and takes it afterwards', async () => {
        const chosen = await everything();
        let second: Promise<unknown> | undefined;

        bench.onPush = () => {
            second ??= writeOf(bench, chosen);
        };

        await expect(writeOf(bench, chosen)).resolves.toMatchObject({ ok: true });
        await expect(second).resolves.toMatchObject({
            ok: false,
            error: { code: 'export-running' },
        });
        await expect(writeOf(bench, chosen)).resolves.toMatchObject({ ok: true });
    });
});

describe('stopping a write', () => {
    it('leaves nothing when stopped before the first file', async () => {
        bench.onPush = stop;

        await expect(writeOf(bench, await everything())).resolves.toEqual(STOPPED);
        await expect(readdir(folder)).resolves.toEqual([]);
    });

    it('leaves not even its folder when stopped with part of it written', async () => {
        let built = 0;

        onText = () => {
            built += 1;

            if (built === 2) {
                stop();
            }
        };

        await expect(writeOf(bench, await everything())).resolves.toEqual(STOPPED);
        await expect(readdir(folder)).resolves.toEqual([]);
    });

    it('leaves nothing when stopped at the last file, and takes the next export', async () => {
        const chosen = await everything();
        let last = 'last.json';

        extra = [{ path: last, of: last, document: { path: last } }];
        onText = (path) => {
            if (path === last) {
                last = '';
                stop();
            }
        };

        await expect(writeOf(bench, chosen)).resolves.toEqual(STOPPED);
        await expect(readdir(folder)).resolves.toEqual([]);
        await expect(writeOf(bench, chosen)).resolves.toEqual({
            ok: true,
            value: { path: join(folder, 'Pasarela') },
        });
    });

    it('asks nothing when stopped before it gets to ask where', async () => {
        const chosen = await everything();
        let asked = 0;

        bench.onAsk = () => {
            asked += 1;
        };

        const answer = writeOf(bench, chosen);

        stop();

        await expect(answer).resolves.toEqual(STOPPED);
        expect(asked).toBe(0);
    });

    it('writes nothing when stopped while the dialog of the system is open', async () => {
        bench.onAsk = stop;

        await expect(writeOf(bench, await everything())).resolves.toEqual(STOPPED);
        await expect(readdir(folder)).resolves.toEqual([]);
        expect(bench.pushed).toEqual([]);
    });

    it('keeps the file that was there when a single one is stopped', async () => {
        const chosen = await idsOf(bench, 'message');

        await writeFile(join(bench.dir, 'out.json'), 'before', 'utf8');
        onText = stop;

        await expect(writeOf(bench, chosen)).resolves.toEqual(STOPPED);
        await expect(readFile(join(bench.dir, 'out.json'), 'utf8')).resolves.toBe('before');
        await expect(readdir(bench.dir)).resolves.not.toContainEqual(
            expect.stringContaining('.mandor-export-'),
        );
    });

    it('answers when there is nothing to stop', async () => {
        await expect(bench.ipc.call(CHANNELS.exportStop, undefined)).resolves.toEqual({
            ok: true,
            value: {},
        });
    });
});

describe('a write that fails half way', () => {
    it('leaves nothing when one document cannot be built among others that can', async () => {
        const chosen = await everything();

        extra = [{ path: 'bad.json', of: 'bad', document: { path: 'bad.json' } }];
        onText = (path) => {
            if (path === 'bad.json') {
                throw new Error('no text for this one');
            }
        };

        await expect(writeOf(bench, chosen)).resolves.toMatchObject({ ok: false });
        await expect(readdir(folder)).resolves.toEqual([]);
    });

    it('leaves nothing and names the fault of the disk when a file cannot be written', async () => {
        const chosen = await everything();

        // The second file of a path finds it taken: the disk refuses half way through.
        extra = [{ path: '0.json', of: 'again', document: { path: '0.json' } }];

        await expect(writeOf(bench, chosen)).resolves.toEqual({
            ok: false,
            error: { code: 'fs-write', message: 'EEXIST' },
        });
        await expect(readdir(folder)).resolves.toEqual([]);
    });
});

describe('what a write is made of', () => {
    it('writes what was shown from the origin it started in, though another is opened', async () => {
        const chosen = await everything();

        onText = () => {
            setActiveOrigin({ id: 'b', name: 'B', kind: 'local', root: join(bench.dir, 'b') });
        };

        await expect(writeOf(bench, chosen)).resolves.toMatchObject({ ok: true });
        await expect(written(folder)).resolves.toContain('registrarPedido');
    });

    it('holds the save that was in flight when it was shown', async () => {
        const save = inTurn(bench.dir, () => writeRequest('consultarpedido', 'renombrado'));
        const chosen = await everything();

        await save;
        await expect(writeOf(bench, chosen)).resolves.toMatchObject({ ok: true });
        await expect(written(folder)).resolves.toContain('renombrado');
    });

    it('is what was marked, though something was saved ahead of it since', async () => {
        const [message = ''] = await idsOf(bench, 'message');
        const [request = ''] = await idsOf(bench, 'request');

        // Main lists a folder by name: this one takes the place of what comes after it.
        await inTurn(bench.dir, () => writeRequest('anterior', 'anterior'));
        await writeOf(bench, [message, request]);

        const texts = await written(folder);

        expect(texts).toContain('registrarPedido');
        expect(texts).toContain('consultarPedido');
        expect(texts).not.toContain('anterior');
    });

    it('is still what was marked when the first write failed', async () => {
        const chosen = await everything();

        bench.folder = join(bench.dir, 'gone');
        await expect(writeOf(bench, chosen)).resolves.toMatchObject({ ok: false });

        await inTurn(bench.dir, () => writeRequest('anterior', 'anterior'));
        bench.folder = folder;
        await expect(writeOf(bench, chosen)).resolves.toMatchObject({ ok: true });
        await expect(written(folder)).resolves.not.toContain('anterior');
    });

    it('lets the app answer another channel while it writes a thousand requests', async () => {
        const names = Array.from({ length: 1000 }, (_, index) => `r${String(index)}`);
        const order: string[] = [];
        let other: Promise<unknown> | undefined;

        await writeRequestsLike(bench.dir, 'consultarpedido', names);

        const chosen = await everything();

        expect(chosen.length).toBeGreaterThan(1000);
        bench.onPush = () => {
            other ??= writeOf(bench, []).then(() => order.push('other'));
        };

        await writeOf(bench, chosen).then(() => order.push('write'));
        await other;

        expect(order).toEqual(['other', 'write']);
    });
});
