import {
    CHANNELS,
    docCreateResultSchema,
    docListResultSchema,
    docReadResultSchema,
    docRevertResultSchema,
    emptyResultSchema,
    type CoreBridge,
} from '@mandor/ipc';

import type { BridgeCall } from '../bridge-call.js';

/** The markdown of a workspace: its docs and the folders they are kept in. */
export function createDocBridge(call: BridgeCall): CoreBridge['doc'] {
    return {
        create: (input) => call(CHANNELS.docCreate, docCreateResultSchema, input),
        delete: (input) => call(CHANNELS.docDelete, emptyResultSchema, input),
        list: (input) => call(CHANNELS.docList, docListResultSchema, input),
        read: (input) => call(CHANNELS.docRead, docReadResultSchema, input),
        rename: (input) => call(CHANNELS.docRename, emptyResultSchema, input),
        write: (input) => call(CHANNELS.docWrite, emptyResultSchema, input),
        revert: (input) => call(CHANNELS.docRevert, docRevertResultSchema, input),
        createFolder: (input) => call(CHANNELS.docCreateFolder, emptyResultSchema, input),
        renameFolder: (input) => call(CHANNELS.docRenameFolder, emptyResultSchema, input),
        deleteFolder: (input) => call(CHANNELS.docDeleteFolder, emptyResultSchema, input),
        move: (input) => call(CHANNELS.docMove, emptyResultSchema, input),
    };
}
