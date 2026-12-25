import { describe, expect, it, vi } from 'vitest';

import type { ImportJob } from '../../src/import/import-batch.js';
import { createImportQueue, type ImportQueue } from '../../src/import/import-queue.js';
import { createImportTray, type ImportTray } from '../../src/import/import-tray.js';
import type { LandResult } from '../../src/import/land-document.js';
import { fixtureFormat } from '../interop/fixture-format.js';
import { readNamed, stubReaders } from './support/stub-readers.js';

type Landing = {
    name: string;
    job: ImportJob;
    end: (result: LandResult) => void;
    fail: (error: Error) => void;
};

type Line = { queue: ImportQueue; tray: ImportTray; landing: Landing[]; logged: string[] };

const DONE: LandResult = { landed: { workspaceId: 'shop', collection: null } };

/** Documents that are ready, and a landing that ends when the test says. */
async function lineOf(names: readonly string[]): Promise<Line> {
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
        logger,
    });
    const landing: Landing[] = [];
    const queue = createImportQueue({
        tray,
        logger,
        language: () => 'en',
        land: (entry, job) =>
            new Promise((end, fail) => {
                landing.push({ name: entry.row.file, job, end, fail });
            }),
    });

    tray.add(
        names.map((name) => ({
            file: name,
            chosen: true,
            source: { name, text: name },
            bytes: name.length,
        })),
        { scope: 'workspace' },
        { id: 'local', root: 'nowhere' },
    );
    await vi.waitFor(() => {
        expect(tray.rows().every((row) => row.state === 'ready')).toBe(true);
    });

    return { queue, tray, landing, logged };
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
