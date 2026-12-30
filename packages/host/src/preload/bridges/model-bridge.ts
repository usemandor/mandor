import {
    CHANNELS,
    emptyResultSchema,
    modelCreateResultSchema,
    modelListResultSchema,
    modelReadResultSchema,
    modelRenameResultSchema,
    modelSchemasResultSchema,
    modelUsesResultSchema,
    type CoreBridge,
} from '@mandor/ipc';

import type { BridgeCall } from '../bridge-call.js';

/** The models of a workspace and the folders they are kept in. */
export function createModelBridge(call: BridgeCall): CoreBridge['model'] {
    return {
        create: (input) => call(CHANNELS.modelCreate, modelCreateResultSchema, input),
        delete: (input) => call(CHANNELS.modelDelete, emptyResultSchema, input),
        list: (input) => call(CHANNELS.modelList, modelListResultSchema, input),
        read: (input) => call(CHANNELS.modelRead, modelReadResultSchema, input),
        rename: (input) => call(CHANNELS.modelRename, modelRenameResultSchema, input),
        write: (input) => call(CHANNELS.modelWrite, emptyResultSchema, input),
        revert: (input) => call(CHANNELS.modelRevert, modelReadResultSchema, input),
        createFolder: (input) => call(CHANNELS.modelCreateFolder, emptyResultSchema, input),
        renameFolder: (input) => call(CHANNELS.modelRenameFolder, emptyResultSchema, input),
        deleteFolder: (input) => call(CHANNELS.modelDeleteFolder, emptyResultSchema, input),
        move: (input) => call(CHANNELS.modelMove, emptyResultSchema, input),
        uses: (input) => call(CHANNELS.modelUses, modelUsesResultSchema, input),
        schemas: (input) => call(CHANNELS.modelSchemas, modelSchemasResultSchema, input),
    };
}
