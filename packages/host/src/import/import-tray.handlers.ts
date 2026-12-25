import type { InteropFormat } from '@mandor/interop-core';
import {
    CHANNELS,
    importAddRequestSchema,
    importForgetRequestSchema,
    success,
    type ImportAddRequest,
    type ImportAdded,
    type Result,
} from '@mandor/ipc';

import { checkedRequest } from '../ipc/checked-request.js';
import { failureOf } from '../ipc/failure-of.js';
import type { HandlerIpc } from '../ipc/handler-ipc.js';
import { pushToWindow, type PushTarget } from '../ipc/push-to-window.js';
import { activeRepo } from '../origin/active-repo.js';
import { arrivingDocuments, type Arrival } from './arriving-documents.js';
import type { ChooseDocument } from './choose-document.js';
import type { ImportTray } from './import-tray.js';

export type ImportTrayHandlerDeps = {
    tray: ImportTray;
    formats: readonly InteropFormat[];
    chooseDocument: ChooseDocument;
    /** The window that hears the rows. */
    target: PushTarget;
};

/**
 * The channels of the list of documents: add to it from a dialog or from what was dropped, ask it
 * again and take documents out. Rows that change are pushed for as long as the window is there.
 */
export function registerImportTrayHandlers(
    ipc: HandlerIpc,
    deps: ImportTrayHandlerDeps,
): () => void {
    const unsubscribe = deps.tray.subscribe((push) => {
        pushToWindow(deps.target, CHANNELS.importRowsChanged, push);
    });

    ipc.handle(CHANNELS.importAdd, (_event, raw) => addDocuments(raw, deps));
    ipc.handle(CHANNELS.importRows, () => Promise.resolve(success({ rows: deps.tray.rows() })));
    ipc.handle(CHANNELS.importForget, (_event, raw) => {
        const request = checkedRequest(importForgetRequestSchema, raw);

        if (request.ok) {
            deps.tray.forget(request.value.ids);
        }

        return Promise.resolve(request.ok ? success({}) : request);
    });

    return () => {
        ipc.removeHandler(CHANNELS.importAdd);
        ipc.removeHandler(CHANNELS.importRows);
        ipc.removeHandler(CHANNELS.importForget);
        unsubscribe();
        deps.tray.forgetIdle();
    };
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

        const documents = await arrivingDocuments(arrival, formats, new AbortController().signal);

        tray.add(documents, request.value.door, repo.value);

        return success({ added: documents.length });
    } catch (error) {
        return failureOf(error);
    }
}
