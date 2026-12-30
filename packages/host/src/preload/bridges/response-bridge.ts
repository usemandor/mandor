import {
    CHANNELS,
    emptyResultSchema,
    modelUsesResultSchema,
    responseAddResultSchema,
    responseCreateResultSchema,
    responseReadResultSchema,
    responseRenameResultSchema,
    type CoreBridge,
} from '@mandor/ipc';

import type { BridgeCall } from '../bridge-call.js';

/** The shared responses of a workspace. */
export function createResponseBridge(call: BridgeCall): CoreBridge['response'] {
    return {
        create: (input) => call(CHANNELS.responseCreate, responseCreateResultSchema, input),
        read: (input) => call(CHANNELS.responseRead, responseReadResultSchema, input),
        write: (input) => call(CHANNELS.responseWrite, emptyResultSchema, input),
        rename: (input) => call(CHANNELS.responseRename, responseRenameResultSchema, input),
        delete: (input) => call(CHANNELS.responseDelete, emptyResultSchema, input),
        uses: (input) => call(CHANNELS.responseUses, modelUsesResultSchema, input),
        add: (input) => call(CHANNELS.responseAdd, responseAddResultSchema, input),
        remove: (input) => call(CHANNELS.responseRemove, emptyResultSchema, input),
    };
}
