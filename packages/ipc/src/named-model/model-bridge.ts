import type { ModelNode } from '@mandor/schema';

import type { Empty, Result } from '../result/result.js';

import type { ModelCreateRequest } from './model-create.js';
import type { ModelDeleteRequest } from './model-delete.js';
import type {
    ModelFolderCreateRequest,
    ModelFolderDeleteRequest,
    ModelFolderRenameRequest,
} from './model-folder.js';
import type { ModelListRequest } from './model-list.js';
import type { ModelMoveRequest } from './model-move.js';
import type { ModelRead, ModelReadRequest } from './model-read.js';
import type { ModelRenameAnswer, ModelRenameRequest } from './model-rename.js';
import type { ModelRevertRequest } from './model-revert.js';
import type { ModelSchema, ModelSchemasRequest } from './model-schemas.js';
import type { ModelUsed, ModelUsesRequest } from './model-uses.js';
import type { ModelWriteRequest } from './model-write.js';

/** Everything a renderer may do to the models of a workspace, and nothing else. */
export type ModelBridge = {
    /** One more model under the name given; a name somebody has is refused. */
    create: (input: ModelCreateRequest) => Promise<Result<string>>;
    delete: (input: ModelDeleteRequest) => Promise<Result<Empty>>;
    list: (input: ModelListRequest) => Promise<Result<ModelNode[]>>;
    createFolder: (input: ModelFolderCreateRequest) => Promise<Result<Empty>>;
    renameFolder: (input: ModelFolderRenameRequest) => Promise<Result<Empty>>;
    deleteFolder: (input: ModelFolderDeleteRequest) => Promise<Result<Empty>>;
    /** A model or a folder changes of folder, or of place among its siblings. */
    move: (input: ModelMoveRequest) => Promise<Result<Empty>>;
    read: (input: ModelReadRequest) => Promise<Result<ModelRead>>;
    /** The model takes the name given, and every schema that calls it follows. */
    rename: (input: ModelRenameRequest) => Promise<Result<ModelRenameAnswer>>;
    write: (input: ModelWriteRequest) => Promise<Result<Empty>>;
    revert: (input: ModelRevertRequest) => Promise<Result<ModelRead>>;
    uses: (input: ModelUsesRequest) => Promise<Result<ModelUsed[]>>;
    schemas: (input: ModelSchemasRequest) => Promise<Result<ModelSchema[]>>;
};
