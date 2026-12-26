import { describe, expect, it, vi } from 'vitest';

import { createHeavyTurns } from '../../src/import/heavy-document.js';
import type { ImportJob } from '../../src/import/import-batch.js';
import { createImportQueue, type ImportQueue } from '../../src/import/import-queue.js';
import { createImportTray, type ImportTray } from '../../src/import/import-tray.js';
import type { LandResult } from '../../src/import/land-document.js';
import { fixtureFormat } from '../interop/fixture-format.js';
import { readNamed, stubReaders } from './support/stub-readers.js';

type Landing = {
    name: string;
    job: ImportJob;
    ahead: Promise<unknown>;
    end: (result: LandResult) => void;
    fail: (error: Error) => void;
};

type Line = {
    queue: ImportQueue;
    tray: ImportTray;
    landing: Landing[];
    logged: string[];
    /** What the queue said last about whether it writes. */
    isWriting: () => boolean | undefined;
};

const DONE: LandResult = { landed: { workspaceId: 'shop', collection: null } };

/** Documents that are ready, and a landing that ends when the test says. */
async function lineOf(names: readonly string[], bytes = 1): Promise<Line> {
    const logged: string[] = [];
    const logger = {
        log: (_level: string, message: string) => logged.push(message),
        flush: () => Promise.resolve(),
    };
    const tray = createImportTray({
        formats: [fixtureFormat],
        stores: [],
        folderSettings: [],
        readers: stubReaders(readNamed),
        heavy: createHeavyTurns(),
        logger,
    });
    const landing: Landing[] = [];
    const heard: boolean[] = [];
    const queue = createImportQueue({
        tray,
        heavy: createHeavyTurns(),
        logger,
        language: () => 'en',
        onWriting: (isWriting) => heard.push(isWriting),
        land: (entry, job, ahead) =>
            new Promise((end, fail) => {
                landing.push({ name: entry.row.file, job, ahead, end, fail });
            }),
    });

    tray.add(
        names.map((name) => ({
            file: name,
            chosen: true,
            source: { name, text: name },
            bytes,
        })),
        { scope: 'workspace' },
        { id: 'local', root: 'nowhere' },
    );
    await vi.waitFor(() => {
        expect(tray.rows().every((row) => row.state === 'ready')).toBe(true);
    });

    return { queue, tray, landing, logged, isWriting: () => heard.at(-1) };
}

function states({ tray }: Line): string[] {
    return tray.rows().map((row) => row.state);
}

function asked({ tray }: Line) {
    return tray.rows().map(({ id }) => ({ id, way: 'update' as const }));
}

describe('the line of documents to write', () => {
    it('writes three at a time, in the order asked', async () => {
        const line = await lineOf(['a', 'b', 'c', 'd', 'e']);

        line.queue.start([...asked(line), ...asked(line), { id: 'nobody', way: 'update' }]);

        expect(states(line)).toEqual(['running', 'running', 'running', 'waiting', 'waiting']);
        expect(line.landing.map(({ name }) => name)).toEqual(['a', 'b', 'c']);

        line.landing[0]?.end(DONE);

        await vi.waitFor(() => {
            expect(states(line)).toEqual(['done', 'running', 'running', 'running', 'waiting']);
        });
    });

    it('lets one land once all those ahead of it have ended, well or not', async () => {
        const line = await lineOf(['a', 'b', 'c']);
        const free: string[] = [];

        line.queue.start(asked(line));

        for (const { name, ahead } of line.landing) {
            void ahead.then(() => free.push(name));
        }

        line.landing[1]?.end(DONE);
        await vi.waitFor(() => {
            expect(states(line)).toEqual(['running', 'done', 'running']);
        });
        expect(free).toEqual(['a']);

        line.landing[0]?.fail(new Error('no'));
        await vi.waitFor(() => {
            expect(free).toEqual(['a', 'b', 'c']);
        });
    });

    it('holds one heavy document at a time, whatever the order they end in', async () => {
        const line = await lineOf(['a', 'b'], 65 * 1024 * 1024);

        line.queue.start(asked(line));
        await vi.waitFor(() => {
            expect(line.landing.map(({ name }) => name)).toEqual(['a']);
        });

        line.landing[0]?.fail(new Error('no'));
        await vi.waitFor(() => {
            expect(line.landing.map(({ name }) => name)).toEqual(['a', 'b']);
        });
    });

    it('says it writes until the last one ends, stopped or not', async () => {
        const line = await lineOf(['a', 'b', 'c', 'd', 'e']);

        line.queue.start(asked(line));
        expect(line.isWriting()).toBe(true);

        line.landing[0]?.end(DONE);
        await vi.waitFor(() => {
            expect(line.landing).toHaveLength(4);
        });
        line.queue.stop();
        line.landing[1]?.end(DONE);
        line.landing[2]?.fail(new Error('no'));
        await vi.waitFor(() => {
            expect(states(line)).toEqual(['done', 'done', 'failed', 'running', 'ready']);
        });
        expect(line.isWriting()).toBe(true);

        line.landing[3]?.end(DONE);
        await vi.waitFor(() => {
            expect(line.isWriting()).toBe(false);
        });
    });

    it('takes out what waits when stopped, and lets what is being written end', async () => {
        const line = await lineOf(['a', 'b', 'c', 'd']);

        line.queue.start(asked(line));
        line.queue.stop();
        line.landing[0]?.end(DONE);

        await vi.waitFor(() => {
            expect(states(line)).toEqual(['done', 'running', 'running', 'ready']);
        });
        expect(line.landing).toHaveLength(3);
    });

    it('keeps one being written in the list, and skips one taken out while waiting', async () => {
        const line = await lineOf(['a', 'b', 'c', 'd', 'e']);
        const ids = line.tray.rows().map((row) => row.id);

        line.queue.start(asked(line));
        line.tray.forget([ids[0] ?? '', ids[3] ?? '']);
        line.landing[0]?.end(DONE);

        await vi.waitFor(() => {
            expect(line.landing.map(({ name }) => name)).toEqual(['a', 'b', 'c', 'e']);
        });
        expect(line.tray.rows()).toHaveLength(4);
    });

    it('says why one failed, without its message, and writes it again when asked', async () => {
        const line = await lineOf(['a']);
        const [id = ''] = line.tray.rows().map((row) => row.id);

        line.queue.start(asked(line));
        line.landing[0]?.fail(new Error('a secret of the document'));

        await vi.waitFor(() => {
            expect(line.tray.rows()[0]).toMatchObject({
                state: 'failed',
                problem: { code: 'failed', detail: 'Error' },
            });
        });
        expect(line.logged.join()).not.toContain('a secret of the document');

        line.queue.retry(id);
        line.queue.retry('nobody');
        line.landing[1]?.end(DONE);

        await vi.waitFor(() => {
            expect(states(line)).toEqual(['done']);
        });
        line.queue.retry(id);
        expect(line.landing).toHaveLength(2);
    });

    it('asks for the same workspace again, made anew if it was deleted', async () => {
        const line = await lineOf(['a']);
        const [id = ''] = line.tray.rows().map((row) => row.id);

        line.queue.start(asked(line));

        const target = line.landing[0]?.job.target;

        Object.assign(target?.creating ?? {}, { made: true });
        line.landing[0]?.end({ problem: { code: 'workspace-gone' } });
        await vi.waitFor(() => {
            expect(states(line)).toEqual(['failed']);
        });
        line.queue.retry(id);

        expect(line.landing[1]?.job.target).toEqual({
            workspaceId: target?.workspaceId,
            creating: { name: 'a', made: false },
        });
    });

    it('writes nothing more once closed', async () => {
        const line = await lineOf(['a', 'b', 'c', 'd']);

        line.queue.close();
        line.queue.start(asked(line));

        expect(line.landing).toHaveLength(0);
    });
});
