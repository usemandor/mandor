import type { InteropFormat } from '@mandor/interop-core';
import {
    CHANNELS,
    importAddRequestSchema,
    importForgetRequestSchema,
    importRetryRequestSchema,
    importStartRequestSchema,
    success,
    type ImportAddRequest,
    type ImportAdded,
    type ImportForgetRequest,
    type Result,
} from '@mandor/ipc';

import { checkedRequest } from '../ipc/checked-request.js';
import { failureOf } from '../ipc/failure-of.js';
import type { HandlerIpc } from '../ipc/handler-ipc.js';
import { pushToWindow, type PushTarget } from '../ipc/push-to-window.js';
import { activeRepo } from '../origin/active-repo.js';
import { arrivingDocuments, type Arrival } from './arriving-documents.js';
import type { ChooseDocument } from './choose-document.js';
import type { ImportQueue } from './import-queue.js';
import type { ImportTray } from './import-tray.js';

export type ImportTrayHandlerDeps = {
    tray: ImportTray;
    queue: ImportQueue;
    formats: readonly InteropFormat[];
    chooseDocument: ChooseDocument;
    /** The window that hears the rows. */
    target: PushTarget;
};

/**
 * The channels of the list of documents: add to it from a dialog or from what was dropped, ask it
 * again, take documents out, and start, stop and retry the writing of them. Rows that change are
 * pushed for as long as the window is there.
 */
export function registerImportTrayHandlers(
    ipc: HandlerIpc,
    deps: ImportTrayHandlerDeps,
): () => void {
    const listings = createListings();
    const unsubscribe = deps.tray.subscribe((push) => {
        pushToWindow(deps.target, CHANNELS.importRowsChanged, push);
    });

    ipc.handle(CHANNELS.importAdd, (_event, raw) =>
        listings.run((signal) => addDocuments(raw, deps, signal)),
    );
    ipc.handle(CHANNELS.importRows, () => Promise.resolve(success({ rows: deps.tray.rows() })));
    ipc.handle(CHANNELS.importForget, (_event, raw) => {
        const request = checkedRequest(importForgetRequestSchema, raw);

        if (request.ok) {
            forget(request.value, deps.tray, listings);
        }

        return Promise.resolve(request.ok ? success({}) : request);
    });

    registerQueueChannels(ipc, deps.queue);

    return () => {
        ipc.removeHandler(CHANNELS.importStart);
        ipc.removeHandler(CHANNELS.importStop);
        ipc.removeHandler(CHANNELS.importRetry);
        ipc.removeHandler(CHANNELS.importAdd);
        ipc.removeHandler(CHANNELS.importRows);
        ipc.removeHandler(CHANNELS.importForget);
        unsubscribe();
        listings.stop();
        deps.tray.forgetIdle();
    };
}

/** What was not started includes what is still being listed, which has no row to go by. */
function forget({ ids }: ImportForgetRequest, tray: ImportTray, listings: Listings): void {
    if (Array.isArray(ids)) {
        tray.forget(ids);

        return;
    }

    listings.stop();
    tray.forgetUnstarted();
}

/** The adds that are still looking at the disk, which whoever closes the dialog does not wait for. */
type Listings = {
    run: <T>(list: (signal: AbortSignal) => Promise<T>) => Promise<T>;
    stop: () => void;
};

function createListings(): Listings {
    const running = new Set<AbortController>();

    return {
        run: async (list) => {
            const listing = new AbortController();

            running.add(listing);

            try {
                return await list(listing.signal);
            } finally {
                running.delete(listing);
            }
        },
        stop: () => {
            for (const listing of running) {
                listing.abort();
            }
        },
    };
}

function registerQueueChannels(ipc: HandlerIpc, queue: ImportQueue): void {
    ipc.handle(CHANNELS.importStart, (_event, raw) => {
        const request = checkedRequest(importStartRequestSchema, raw);

        if (request.ok) {
            queue.start(request.value.documents);
        }

        return Promise.resolve(request.ok ? success({}) : request);
    });
    ipc.handle(CHANNELS.importStop, () => {
        queue.stop();

        return Promise.resolve(success({}));
    });
    ipc.handle(CHANNELS.importRetry, (_event, raw) => {
        const request = checkedRequest(importRetryRequestSchema, raw);

        if (request.ok) {
            queue.retry(request.value.id);
        }

        return Promise.resolve(request.ok ? success({}) : request);
    });
}

/** What a request brings: the paths of its dialog, or what was dropped; none when cancelled. */
async function arrivalOf(
    { from }: ImportAddRequest,
    choose: ChooseDocument,
): Promise<Arrival | null> {
    if (typeof from === 'string') {
        const paths = await choose(from);

        return paths === null ? null : { paths, texts: [] };
    }

    return {
        paths: from.flatMap((document) => ('path' in document ? [document.path] : [])),
        texts: from,
    };
}

async function addDocuments(
    raw: unknown,
    { tray, formats, chooseDocument }: ImportTrayHandlerDeps,
    signal: AbortSignal,
): Promise<Result<ImportAdded>> {
    const request = checkedRequest(importAddRequestSchema, raw);

    if (!request.ok) {
        return request;
    }

    const repo = activeRepo();

    if (!repo.ok) {
        return repo;
    }

    try {
        const arrival = await arrivalOf(request.value, chooseDocument);

        if (arrival === null) {
            return success({ added: null });
        }

        const arrived = await arrivingDocuments(arrival, formats, signal);

        signal.throwIfAborted();

        if ('over' in arrived) {
            return success({ added: null, over: arrived.over });
        }

        tray.add(arrived.documents, request.value.door, repo.value);

        return success({ added: arrived.documents.length });
    } catch (error) {
        return signal.aborted ? success({ added: null }) : failureOf(error);
    }
}
