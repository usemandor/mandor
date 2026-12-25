import {
    CHANNELS,
    emptyResultSchema,
    importAddResultSchema,
    importRowsChangedSchema,
    importRowsResultSchema,
    type CoreBridge,
    type ImportAdd,
    type ImportAddRequest,
} from '@mandor/ipc';

import type { BridgeCall } from '../bridge-call.js';
import type { BridgeIpc } from '../bridge-ipc.js';
import { droppedDocuments, type PathOfFile } from '../dropped-documents.js';
import { subscribe } from '../subscribe.js';

/** Importing documents: the list main keeps of them, with the push of how each row goes. */
export function createImportBridge(
    call: BridgeCall,
    ipc: BridgeIpc,
    pathOf: PathOfFile,
): CoreBridge['import'] {
    return {
        add: async ({ door, from }) =>
            call(CHANNELS.importAdd, importAddResultSchema, {
                door,
                from: await asTold(from, pathOf),
            }),
        start: (input) => call(CHANNELS.importStart, emptyResultSchema, input),
        stop: () => call(CHANNELS.importStop, emptyResultSchema),
        retry: (input) => call(CHANNELS.importRetry, emptyResultSchema, input),
        forget: (input) => call(CHANNELS.importForget, emptyResultSchema, input),
        rows: () => call(CHANNELS.importRows, importRowsResultSchema),
        onRowsChanged: (handler) =>
            subscribe(ipc, CHANNELS.importRowsChanged, (push) => {
                handler(importRowsChangedSchema.parse(push));
            }),
    };
}

/** A dialog goes as asked; what was dropped goes as main can find it again. */
async function asTold(
    from: ImportAdd['from'],
    pathOf: PathOfFile,
): Promise<ImportAddRequest['from']> {
    if (typeof from === 'string') {
        return from;
    }

    return droppedDocuments(from, pathOf);
}
