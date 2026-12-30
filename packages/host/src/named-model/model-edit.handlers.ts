import { restoreFile } from '@mandor/git';
import {
    CHANNELS,
    type Empty,
    type ModelRead,
    modelReadRequestSchema,
    modelRevertRequestSchema,
    modelWriteRequestSchema,
} from '@mandor/ipc';
import {
    componentRepoPath,
    inRepoTurn,
    type ModelChanges,
    modelTextWith,
    writeModel,
} from '@mandor/store-fs';

import { rootedHandler } from '../ipc/rooted-handler.js';
import { cancelCommit } from '../repo/commit-scheduler.js';
import { guardedWrite } from '../repo/guarded-write.js';
import { commitOwed } from '../repo/leftovers.js';
import { trackWrite } from '../runtime/write-drain.js';
import { modelFailure } from './model-failure.js';
import { readAndRemember } from './model-read.js';

/** Nothing comes back from a write: the answer is that it happened. */
const NOTHING: Empty = {};

const readModelHandler = rootedHandler(
    modelReadRequestSchema,
    (root, { workspaceId, name }) => readAndRemember(root, workspaceId, name),
    modelFailure,
);

const writeModelHandler = rootedHandler(
    modelWriteRequestSchema,
    async (root, { workspaceId, name, ...sent }) => {
        const changes: ModelChanges = sent;

        await guardedWrite({
            root,
            // Asked in the turn: the model may be moved while the typing waits for it.
            path: () => componentRepoPath(root, workspaceId, { kind: 'model', name }),
            change: () => Promise.resolve({ kind: 'update-model', name }),
            oursFrom: (base) => modelTextWith(base ?? '', changes),
            write: () => writeModel(root, workspaceId, name, changes),
        });

        return NOTHING;
    },
    modelFailure,
);

/**
 * Undo at the level of the file, as for a doc: back to the last commit, in the turn of the repo
 * so an edit waiting for it does not land afterwards.
 */
function revertModel(
    root: string,
    { workspaceId, name }: { workspaceId: string; name: string },
): Promise<ModelRead> {
    return trackWrite(
        inRepoTurn(root, async () => {
            const path = componentRepoPath(root, workspaceId, { kind: 'model', name });

            await commitOwed(root, [path]);
            cancelCommit(root, path);
            await restoreFile(root, path);

            return readAndRemember(root, workspaceId, name);
        }),
    );
}

const revertModelHandler = rootedHandler(modelRevertRequestSchema, revertModel, modelFailure);

/** The channels that read what one model says and change it. */
export const MODEL_EDIT_HANDLERS = [
    [CHANNELS.modelRead, readModelHandler],
    [CHANNELS.modelWrite, writeModelHandler],
    [CHANNELS.modelRevert, revertModelHandler],
] as const;
