import type { Language } from '@mandor/i18n';
import type { ImportRowState, ImportStartRequest } from '@mandor/ipc';

import type { Logger } from '../log/create-logger.js';
import type { HeavyTurns } from './heavy-document.js';
import { batchJobs, type ImportJob, type Starting } from './import-batch.js';
import type { ImportTray, TrayEntry } from './import-tray.js';
import type { LandResult } from './land-document.js';
import { askedAgain } from './new-workspace.js';
import { faultOf, problemOfLanding } from './problem-of.js';
import { doorOf, isHere } from './read-facts.js';
import { createStandings, type Standings } from './standings.js';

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
    /** Writes a document, which lands once those `ahead` of it in the line have ended. */
    land: (entry: TrayEntry, job: ImportJob, ahead: Promise<unknown>) => Promise<LandResult>;
    heavy: HeavyTurns;
    /** Hears whether documents are being written, each time one starts or ends. */
    onWriting: (isWriting: boolean) => void;
    language: () => Language;
    logger: Logger;
};

type Queue = ImportQueueDeps & {
    /** How each document that was started and has not landed comes in. */
    jobs: Map<string, ImportJob>;
    waiting: string[];
    /** The documents being written, each until it ends. */
    writing: Map<string, Promise<void>>;
    closed: boolean;
};

export function createImportQueue(deps: ImportQueueDeps): ImportQueue {
    const queue: Queue = {
        ...deps,
        jobs: new Map(),
        waiting: [],
        writing: new Map(),
        closed: false,
    };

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

    const ahead = [...queue.waiting, ...queue.writing.keys()];
    const asked = new Map(documents.map(({ id, way }) => [id, way]));
    const starting = [...asked].flatMap(([id, way]) => readyOf(queue, id, way));
    const jobs = batchJobs(starting, {
        language: queue.language,
        earlier: (id) => queue.jobs.get(id)?.target,
        settled: () => written(queue, ahead),
    });

    for (const [id, job] of jobs) {
        queue.jobs.set(id, job);
        enqueue(queue, id);
    }

    pump(queue);
}

/** Resolves once those of these documents that are being written have ended. */
async function written({ writing }: Queue, ids: readonly string[]): Promise<void> {
    await Promise.all(ids.flatMap((id) => writing.get(id) ?? []));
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

function enqueue(queue: Queue, id: string): void {
    queue.tray.update(id, { state: 'waiting', problem: null, written: null });
    queue.waiting.push(id);
}

function stop(queue: Queue): void {
    const back = queue.waiting.splice(0);

    for (const id of back) {
        queue.tray.update(id, { state: 'ready' });
    }

    if (!queue.closed) {
        void lookAgain(queue, back);
    }
}

/**
 * Documents back in the list say again whether the workspace has them, as it may since they were
 * read: what was being written when they were stopped counts too.
 */
async function lookAgain(queue: Queue, ids: readonly string[]): Promise<void> {
    const standings = createStandings();

    await written(queue, [...queue.writing.keys()]);
    await Promise.all(ids.map((id) => lookFor(queue, id, standings)));
}

async function lookFor({ tray }: Queue, id: string, standings: Standings): Promise<void> {
    const entry = tray.entry(id);

    if (entry?.arrivals !== undefined) {
        const { arrivals, door, origin, row } = entry;

        tray.update(id, {
            here: await isHere(origin.root, doorOf(row.holds, door), arrivals, standings),
        });
    }
}

/** What asking again does, by where a document stands. */
const AGAIN: Partial<Record<ImportRowState, (queue: Queue, id: string) => void>> = {
    unreadable: ({ tray }, id) => {
        tray.reread(id);
    },
    failed: (queue, id) => {
        const job = queue.jobs.get(id);

        if (job !== undefined) {
            queue.jobs.set(id, { ...job, target: askedAgain(job.target) });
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
    while (!queue.closed && queue.writing.size < AT_ONCE && queue.waiting.length > 0) {
        const id = queue.waiting.shift() ?? '';
        const ahead = Promise.all(queue.writing.values());
        const ended = run(queue, id, ahead).finally(() => {
            queue.writing.delete(id);
            pump(queue);
        });

        queue.writing.set(id, ended);
    }

    queue.onWriting(queue.writing.size > 0);
}

/** A document taken out of the list while it waited is not written. */
async function run(queue: Queue, id: string, ahead: Promise<unknown>): Promise<void> {
    const entry = queue.tray.entry(id);
    const job = queue.jobs.get(id);

    if (entry === undefined || job === undefined) {
        return;
    }

    queue.tray.update(id, { state: 'running' });

    const result = await landed(queue, () =>
        queue.heavy(entry.bytes, () => queue.land(entry, job, ahead)),
    );

    if ('problem' in result) {
        queue.tray.update(id, { state: 'failed', problem: result.problem, written: null });

        return;
    }

    queue.jobs.delete(id);
    queue.tray.finish(id, result.landed);
}

async function landed({ logger }: Queue, land: () => Promise<LandResult>): Promise<LandResult> {
    try {
        return await land();
    } catch (error) {
        const problem = problemOfLanding(error);
        const fault = faultOf(error, problem);

        if (fault !== undefined) {
            logger.log('error', `a document could not be imported: ${fault}`);
        }

        return { problem };
    }
}
