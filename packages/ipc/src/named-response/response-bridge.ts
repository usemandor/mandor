import type { ModelUsed } from '../named-model/model-uses.js';
import type { Empty, Result } from '../result/result.js';
import type {
    ResponseAddAnswer,
    ResponseAddRequest,
    ResponseRemoveRequest,
} from './response-calls.js';
import type { ResponseCreateRequest } from './response-create.js';
import type { ResponseDeleteRequest } from './response-delete.js';
import type { ResponseRead, ResponseReadRequest } from './response-read.js';
import type { ResponseRenameRequest } from './response-rename.js';
import type { ResponseUsesRequest } from './response-uses.js';
import type { ResponseWriteRequest } from './response-write.js';

/**
 * What a renderer may do to the shared responses of a workspace. They are filed with the models:
 * the tree lists them and the folders are those of the models.
 */
export type ResponseBridge = {
    create: (input: ResponseCreateRequest) => Promise<Result<string>>;
    read: (input: ResponseReadRequest) => Promise<Result<ResponseRead>>;
    write: (input: ResponseWriteRequest) => Promise<Result<Empty>>;
    rename: (input: ResponseRenameRequest) => Promise<Result<{ renamed: number }>>;
    delete: (input: ResponseDeleteRequest) => Promise<Result<Empty>>;
    uses: (input: ResponseUsesRequest) => Promise<Result<ModelUsed[]>>;
    add: (input: ResponseAddRequest) => Promise<Result<ResponseAddAnswer>>;
    remove: (input: ResponseRemoveRequest) => Promise<Result<Empty>>;
};
