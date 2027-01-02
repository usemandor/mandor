import type { GrpcDefinitionEntry } from '@mandor/schema';

import type { Result } from '../result/result.js';
import type {
    GrpcDefinitionAddRequest,
    GrpcDefinitionDeleteRequest,
    GrpcDefinitionListRequest,
    GrpcDefinitionRenameRequest,
} from './grpc-definitions.js';

/** The definitions a workspace keeps, which both apps list and change. */
export type GrpcDefinitionsArea = {
    definitions: (input: GrpcDefinitionListRequest) => Promise<Result<GrpcDefinitionEntry[]>>;
    /** Adds the `.proto` files the person chooses, or reads them again into one that is there. */
    addDefinition: (input: GrpcDefinitionAddRequest) => Promise<Result<GrpcDefinitionEntry | null>>;
    renameDefinition: (input: GrpcDefinitionRenameRequest) => Promise<Result<object>>;
    deleteDefinition: (input: GrpcDefinitionDeleteRequest) => Promise<Result<object>>;
};
