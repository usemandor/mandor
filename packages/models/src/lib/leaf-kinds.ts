import type { Empty, Result } from '@mandor/ipc';
import type { ResourceUri } from '@mandor/schema';
import { bridge } from '@mandor/shell';

import { modelsStore } from '../models-store.js';
import { duplicateModel } from './duplicate-model.js';
import { duplicateResponse } from './duplicate-response.js';
import type { ComponentKind, ComponentLeaf, ModelLeaf, ResponseLeaf } from './model-nodes.js';
import { modelResource } from './model-resource.js';
import { openModel, type OpenModelOptions } from './open-model.js';
import { openResponse } from './open-response.js';
import {
    cancelModelWrite,
    flushModelWrite,
    holdModelWrite,
    scheduleModelWrite,
} from './pending-model-write.js';
import {
    cancelResponseWrite,
    flushResponseWrite,
    holdResponseWrite,
    scheduleResponseWrite,
} from './pending-response-write.js';
import { responseResource } from './response-resource.js';

type Named = { workspaceId: string; name: string };

/** What the tree does to a line that is no folder, each kind in its own way. */
type LeafKind = {
    resourceOf: (origin: string, workspaceId: string, name: string) => ResourceUri;
    open: (name: string, options: OpenModelOptions) => string | undefined;
    rename: (
        input: Named & { to: string },
    ) => Promise<Result<{ renamed: number; review?: readonly unknown[] }>>;
    remove: (input: Named & { folder?: string }) => Promise<Result<Empty>>;
    duplicate: (workspaceId: string, node: ComponentLeaf) => Promise<void>;
    flush: (resource: ResourceUri) => Promise<unknown>;
    hold: (resource: ResourceUri) => () => void;
    cancel: (resource: ResourceUri) => void;
    /** Writes on the file that stayed what the window holds, after a change of it was refused. */
    resend: (resource: ResourceUri) => void;
};

function reportWrite(code: Parameters<ReturnType<typeof modelsStore.getState>['setError']>[0]) {
    modelsStore.getState().setError(code);
}

export const LEAF_KINDS: Record<ComponentKind, LeafKind> = {
    model: {
        resourceOf: modelResource,
        open: openModel,
        rename: (input) => bridge.model.rename(input),
        remove: (input) => bridge.model.delete(input),
        duplicate: (workspaceId, node) => duplicateModel(workspaceId, node as ModelLeaf),
        flush: flushModelWrite,
        hold: holdModelWrite,
        cancel: cancelModelWrite,
        resend: (resource) => {
            const kept = modelsStore.getState().texts[resource];

            if (kept !== undefined) {
                scheduleModelWrite(resource, kept, reportWrite);
            }
        },
    },
    response: {
        resourceOf: responseResource,
        open: openResponse,
        rename: (input) => bridge.response.rename(input),
        remove: (input) => bridge.response.delete(input),
        duplicate: (workspaceId, node) => duplicateResponse(workspaceId, node as ResponseLeaf),
        flush: flushResponseWrite,
        hold: holdResponseWrite,
        cancel: cancelResponseWrite,
        resend: (resource) => {
            const kept = modelsStore.getState().answers[resource];

            if (kept !== undefined) {
                scheduleResponseWrite(resource, kept, reportWrite);
            }
        },
    },
};
