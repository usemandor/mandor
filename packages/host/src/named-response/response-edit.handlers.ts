import {
    CHANNELS,
    type Empty,
    responseReadRequestSchema,
    responseWriteRequestSchema,
} from '@mandor/ipc';
import {
    componentRepoPath,
    readResponse,
    readTextOrNull,
    type ResponseChanges,
    responseTextWith,
    writeResponse,
} from '@mandor/store-fs';
import { join } from 'node:path';

import { rootedHandler } from '../ipc/rooted-handler.js';
import { modelFailure } from '../named-model/model-failure.js';
import { announceImport } from '../origin/origin-runtime.js';
import { guardedWrite } from '../repo/guarded-write.js';
import { rememberText } from '../repo/known-texts.js';
import { callingEntities } from './calling-entities.js';

/** Nothing comes back from a write: the answer is that it happened. */
const NOTHING: Empty = {};

const readResponseHandler = rootedHandler(
    responseReadRequestSchema,
    async (root, { workspaceId, name }) => {
        const path = componentRepoPath(root, workspaceId, { kind: 'response', name });
        // Noted first, so a write made over what was read is laid over what changed since.
        const text = await readTextOrNull(join(root, path));
        const response = await readResponse(root, workspaceId, name);

        rememberText(root, path, text);

        return response;
    },
    modelFailure,
);

const writeResponseHandler = rootedHandler(
    responseWriteRequestSchema,
    async (root, { workspaceId, name, ...sent }) => {
        const changes: ResponseChanges = sent;

        await guardedWrite({
            root,
            // Asked in the turn: the response may be moved while the typing waits for it.
            path: () => componentRepoPath(root, workspaceId, { kind: 'response', name }),
            change: () => Promise.resolve({ kind: 'update-response', name }),
            oursFrom: (base) => responseTextWith(base ?? '', changes),
            write: () => writeResponse(root, workspaceId, name, changes),
        });
        // Every request that calls it answers with it: what the window holds of them is read again.
        announceImport(root, await callingEntities(root, workspaceId, name));

        return NOTHING;
    },
    modelFailure,
);

/** The channels that read what one shared response says and change it. */
export const RESPONSE_EDIT_HANDLERS = [
    [CHANNELS.responseRead, readResponseHandler],
    [CHANNELS.responseWrite, writeResponseHandler],
] as const;
