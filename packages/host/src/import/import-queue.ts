import type { Language } from '@mandor/i18n';
import type { ImportRowState, ImportStartRequest } from '@mandor/ipc';

import type { Logger } from '../log/create-logger.js';
import { batchJobs, type ImportJob, type Starting } from './import-batch.js';
import type { ImportTray, TrayEntry } from './import-tray.js';
import type { LandResult } from './land-document.js';
import { faultOf, problemOf } from './problem-of.js';
import { isHere } from './read-facts.js';

/** How many documents are written at a time. */
const AT_ONCE = 3;

export type ImportQueue = {
    /** Puts documents that are ready in line, each with the way it comes in. */
    start: (documents: ImportStartRequest['documents']) => void;
    /** Takes out of the line what waits; what is being written ends. */
    stop: () => void;
    /** Writes again a document that failed, or reads again one that could not be read. */
    retry: (id: string) => void;
    /** Stops for good, on the way out of the app. */
    close: () => void;
};

export type ImportQueueDeps = {
    tray: ImportTray;
    land: (entry: TrayEntry, job: ImportJob) => Promise<LandResult>;
    language: () => Language;
    logger: Logger;
};

type Queue = ImportQueueDeps & {
    jobs: Map<string, ImportJob>;
    waiting: string[];
    running: number;
    closed: boolean;
};

export function createImportQueue(deps: ImportQueueDeps): ImportQueue {
    const queue: Queue = { ...deps, jobs: new Map(), waiting: [], running: 0, closed: false };

    return {
        start: (documents) => {
            start(queue, documents);
        },
        stop: () => {
            stop(queue);
        },
        retry: (id) => {
            retry(queue, id);
        },
        close: () => {
            queue.closed = true;
            stop(queue);
        },
    };
}

function start(queue: Queue, documents: ImportStartRequest['documents']): void {
    forgetGone(queue);

    const asked = new Map(documents.map(({ id, way }) => [id, way]));
    const starting = [...asked].flatMap(([id, way]) => readyOf(queue, id, way));

    for (const [id, job] of batchJobs(starting, queue.language)) {
        queue.jobs.set(id, job);
        enqueue(queue, id);
    }

    for (const { entry } of starting) {
        void lookAgain(queue, entry);
    }

    pump(queue);
}

/** A failed document taken out of the list will not be asked for again. */
function forgetGone({ jobs, tray }: Queue): void {
    for (const id of jobs.keys()) {
        if (tray.entry(id) === undefined) {
            jobs.delete(id);
        }
    }
}

/** Only a document read and waiting for nothing is put in line. */
function readyOf({ tray }: Queue, id: string, way: Starting['way']): Starting[] {
    const entry = tray.entry(id);

    if (entry?.row.state !== 'ready') {
        return [];
    }

    return [{ entry, way }];
}

/** What the workspace holds may have changed since the document was read. */
async function lookAgain(
    { tray }: Queue,
    { arrivals, door, origin, row }: TrayEntry,
): Promise<void> {
    if (arrivals !== undefined) {
        tray.update(row.id, { here: await isHere(origin.root, door, arrivals) });
    }
}

function enqueue(queue: Queue, id: string): void {
    queue.tray.update(id, { state: 'waiting', problem: null, written: null });
    queue.waiting.push(id);
}

function stop(queue: Queue): void {
    for (const id of queue.waiting.splice(0)) {
        queue.tray.update(id, { state: 'ready' });
    }
}

/** What asking again does, by where a document stands. */
const AGAIN: Partial<Record<ImportRowState, (queue: Queue, id: string) => void>> = {
    unreadable: ({ tray }, id) => {
        tray.reread(id);
    },
    failed: (queue, id) => {
        if (queue.jobs.has(id)) {
            queue.tray.unread(id);
            enqueue(queue, id);
            pump(queue);
        }
    },
};

function retry(queue: Queue, id: string): void {
    const state = queue.tray.entry(id)?.row.state;

    if (state !== undefined) {
        AGAIN[state]?.(queue, id);
    }
}

function pump(queue: Queue): void {
    while (!queue.closed && queue.running < AT_ONCE && queue.waiting.length > 0) {
        const id = queue.waiting.shift() ?? '';

        queue.running += 1;
        void run(queue, id).finally(() => {
            queue.running -= 1;
            pump(queue);
        });
    }
}

/** A document taken out of the list while it waited is not written. */
async function run(queue: Queue, id: string): Promise<void> {
    const entry = queue.tray.entry(id);
    const job = queue.jobs.get(id);

    if (entry === undefined || job === undefined) {
        return;
    }

    queue.tray.update(id, { state: 'running' });

    const result = await landed(queue, entry, job);

    if ('problem' in result) {
        queue.tray.update(id, { state: 'failed', problem: result.problem, written: null });

        return;
    }

    queue.jobs.delete(id);
    queue.tray.update(id, { state: 'done', landed: result.landed });
}

async function landed(queue: Queue, entry: TrayEntry, job: ImportJob): Promise<LandResult> {
    try {
        return await queue.land(entry, job);
    } catch (error) {
        const fault = faultOf(error);

        if (fault !== undefined) {
            queue.logger.log('error', `a document could not be imported: ${fault}`);
        }

        return { problem: problemOf(error) };
    }
}
