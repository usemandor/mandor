import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { measureStart, reportRetainers, type WaitUntil } from './measure-start.js';
import { snapshotOf } from './snapshot-of.js';

type Session = {
    detach: () => Promise<void>;
    on: (event: string, listener: (payload: { chunk: string }) => void) => unknown;
    send: (method: string) => Promise<unknown>;
};

type FakePage = {
    context: () => { newCDPSession: (page: FakePage) => Promise<Session> };
    evaluate: (script: string) => Promise<unknown>;
    mouse: { move: (x: number, y: number) => Promise<void> };
};

const ANSWERS: Record<string, unknown> = {
    'Memory.getDOMCounters': { documents: 1, jsEventListeners: 10, nodes: 500 },
    'Runtime.getHeapUsage': { totalSize: 0, usedSize: 8 * 1024 * 1024 },
};

/** The heap a snapshot of the window streams: one object that holds a hundred KB. */
const HEAP = JSON.stringify(
    snapshotOf([{ name: 'HeldByTheWindow', size: 100 * 1024, type: 'object' }]),
);

/** A session of the window: it reads its memory, and streams its heap when asked for a snapshot. */
function sessionOfTheWindow(): Session {
    const listeners: ((payload: { chunk: string }) => void)[] = [];
    const streams: Record<string, () => void> = {
        'HeapProfiler.takeHeapSnapshot': () => {
            listeners.forEach((listener) => {
                listener({ chunk: HEAP });
            });
        },
    };

    return {
        detach: () => Promise.resolve(),
        on: (_, listener) => listeners.push(listener),
        send: (method) => {
            streams[method]?.();

            return Promise.resolve(ANSWERS[method] ?? {});
        },
    };
}

const page: FakePage = {
    context: () => ({ newCDPSession: () => Promise.resolve(sessionOfTheWindow()) }),
    evaluate: () => Promise.resolve(true),
    mouse: { move: () => Promise.resolve() },
};

/** Asks again until the answer is true, the way the runner does, with a ceiling. */
const until: WaitUntil = async (ready) => {
    for (let round = 0; round < 5; round += 1) {
        if (await ready()) {
            return;
        }
    }

    throw new Error('never ready');
};

let dir: string;
let closed: number;
let opens: number;

beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'mandor-measure-start-'));
    closed = 0;
    opens = 0;
});

afterEach(async () => {
    await rm(dir, { force: true, recursive: true, maxRetries: 10 });
});

function opened(log: string) {
    return async () => {
        opens += 1;
        await writeFile(join(dir, 'mandor.log'), log);

        return {
            app: {
                close: () => {
                    closed += 1;

                    return Promise.resolve();
                },
                evaluate: () =>
                    Promise.resolve({
                        heapUsed: 3 * 1024 * 1024,
                        metrics: [{ memory: { workingSetSize: 2048 }, type: 'Tab' }],
                    }),
            },
            page,
        };
    };
}

describe('one measured start', () => {
    it('tells when the window was ready and the memory it rests at, and closes the app', async () => {
        const log = '2026-10-08T10:00:00.000Z info startup host-start=10 window-ready=850\n';

        const measure = await measureStart(dir, opened(log), until);

        expect(measure.windowReadyMs).toBe(850);
        expect(measure.memory).toMatchObject({
            domNodes: 500,
            heapUsedMb: 8,
            mainHeapUsedMb: 3,
            workingSetMb: 2,
        });
        expect(closed).toBe(1);
    });

    it('forgets the log of an earlier start before it opens the app', async () => {
        await writeFile(join(dir, 'mandor.log'), 'old line\n');

        await measureStart(
            dir,
            opened('2026-10-08T10:00:00.000Z info startup host-start=1 window-ready=5\n'),
            until,
        );

        expect(await readFile(join(dir, 'mandor.log'), 'utf8')).not.toContain('old line');
    });

    it('closes the app when the window never says it is ready', async () => {
        await expect(measureStart(dir, opened('nothing to see\n'), until)).rejects.toThrow(
            'never ready',
        );
        expect(closed).toBe(1);
    });
});

describe('who holds the heap of a start near its ceiling', () => {
    const READY = '2026-10-08T10:00:00.000Z info startup host-start=10 window-ready=850\n';

    async function reported(heap: { ceilingMb: number | undefined; usedMb: number }) {
        const reports: string[] = [];

        await reportRetainers(heap, { open: opened(READY), until, userDataDir: dir }, (text) => {
            reports.push(text);

            return Promise.resolve();
        });

        return reports;
    }

    it('opens nothing while the heap stays under 90 % of its ceiling', async () => {
        await expect(reported({ ceilingMb: 20, usedMb: 18 })).resolves.toEqual([]);
        expect(opens).toBe(0);
    });

    it('opens nothing where no ceiling was measured', async () => {
        await expect(reported({ ceilingMb: undefined, usedMb: 500 })).resolves.toEqual([]);
        expect(opens).toBe(0);
    });

    it('past 90 % of it, names what holds the heap of one more start at rest, and closes it', async () => {
        const reports = await reported({ ceilingMb: 20, usedMb: 18.5 });

        expect(reports).toHaveLength(1);
        expect(reports[0]).toContain('HeldByTheWindow');
        expect(opens).toBe(1);
        expect(closed).toBe(1);
    });
});
