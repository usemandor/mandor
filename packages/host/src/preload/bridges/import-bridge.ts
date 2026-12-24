import {
    CHANNELS,
    emptyResultSchema,
    importAddResultSchema,
    importApplyResultSchema,
    importPickResultSchema,
    importPlanBuildResultSchema,
    importProgressPushSchema,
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

/**
 * Importing documents: the list main keeps of them, with the push of how each row goes; and the
 * single document of before, its difference built first and written once.
 */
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
        plan: (input) => call(CHANNELS.importPlanBuild, importPlanBuildResultSchema, input),
        apply: (input) => call(CHANNELS.importApply, importApplyResultSchema, input),
        pick: (input) => call(CHANNELS.importPick, importPickResultSchema, input),
        cancel: () => call(CHANNELS.importCancel, emptyResultSchema),
        onProgress: (handler) =>
            subscribe(ipc, CHANNELS.importProgress, (push) => {
                handler(importProgressPushSchema.parse(push));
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
