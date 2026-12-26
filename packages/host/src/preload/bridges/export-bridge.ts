import {
    CHANNELS,
    emptyResultSchema,
    exportOutlineResultSchema,
    exportProgressPushSchema,
    exportWriteResultSchema,
    type CoreBridge,
} from '@mandor/ipc';

import type { BridgeCall } from '../bridge-call.js';
import type { BridgeIpc } from '../bridge-ipc.js';
import { subscribe } from '../subscribe.js';

/**
 * Exports of the workspace: the tree of what would leave, then what it leaves in; and the push of
 * how the write goes, with the way to stop it.
 */
export function createExportBridge(call: BridgeCall, ipc: BridgeIpc): CoreBridge['export'] {
    return {
        outline: (input) => call(CHANNELS.exportOutline, exportOutlineResultSchema, input),
        write: (input) => call(CHANNELS.exportWrite, exportWriteResultSchema, input),
        stop: () => call(CHANNELS.exportStop, emptyResultSchema),
        release: () => call(CHANNELS.exportRelease, emptyResultSchema),
        retry: () => call(CHANNELS.exportRetry, exportWriteResultSchema),
        onProgress: (handler) =>
            subscribe(ipc, CHANNELS.exportProgress, (push) => {
                handler(exportProgressPushSchema.parse(push));
            }),
    };
}
