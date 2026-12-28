import {
    CHANNELS,
    changeDiffResultSchema,
    changeReadResultSchema,
    changesListResultSchema,
    changesPendingResultSchema,
    changeUndoResultSchema,
    type CoreBridge,
} from '@mandor/ipc';

import type { BridgeCall } from '../bridge-call.js';
import type { BridgeIpc } from '../bridge-ipc.js';
import { subscribe } from '../subscribe.js';

/** The history of an origin: its pages, one change with its texts, and going back. */
export function createChangesBridge(call: BridgeCall, ipc: BridgeIpc): CoreBridge['changes'] {
    return {
        list: (input) => call(CHANNELS.changesList, changesListResultSchema, input),
        read: (input) => call(CHANNELS.changesRead, changeReadResultSchema, input),
        diff: (input) => call(CHANNELS.changesDiff, changeDiffResultSchema, input),
        undo: (input) => call(CHANNELS.changesUndo, changeUndoResultSchema, input),
        restore: (input) => call(CHANNELS.changesRestore, changeUndoResultSchema, input),
        pending: (input) => call(CHANNELS.changesPending, changesPendingResultSchema, input),
        onMoved: (handler) =>
            subscribe(ipc, CHANNELS.changesMoved, () => {
                handler();
            }),
    };
}
