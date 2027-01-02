import {
    CHANNELS,
    emptyResultSchema,
    grpcDefinitionAddResultSchema,
    grpcDefinitionListResultSchema,
    type GrpcDefinitionsArea,
} from '@mandor/ipc';

import type { BridgeCall } from '../bridge-call.js';

/** The definitions a workspace keeps, which both windows list and change. */
export function createGrpcDefinitionsBridge(call: BridgeCall): GrpcDefinitionsArea {
    return {
        definitions: (input) =>
            call(CHANNELS.grpcDefinitionList, grpcDefinitionListResultSchema, input),
        addDefinition: (input) =>
            call(CHANNELS.grpcDefinitionAdd, grpcDefinitionAddResultSchema, input),
        renameDefinition: (input) => call(CHANNELS.grpcDefinitionRename, emptyResultSchema, input),
        deleteDefinition: (input) => call(CHANNELS.grpcDefinitionDelete, emptyResultSchema, input),
    };
}
