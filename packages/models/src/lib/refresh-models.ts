import type { ChangedEntity } from '@mandor/schema';
import { fireAndForget } from '@mandor/shell';

import { modelsStore } from '../models-store.js';
import { loadModelSchemas } from './load-model-schemas.js';
import { reloadModelText } from './load-model-text.js';
import { loadResponse } from './load-response.js';
import { loadModels } from './load-models.js';
import { modelNameOf, modelWorkspaceOf } from './model-resource.js';
import { responseNameOf, responseWorkspaceOf } from './response-resource.js';

/** The name of the component a change is of, when it is of one of that area. */
function changedOf(area: 'model' | 'response') {
    return (entity: ChangedEntity): string[] => (entity.area === area ? [entity.name] : []);
}

/** Reads again the open responses that changed. */
function refreshResponses(workspaceId: string, changes: readonly ChangedEntity[]): void {
    const changed = changes.flatMap(changedOf('response'));

    for (const resource of Object.keys(modelsStore.getState().answers)) {
        const own = responseWorkspaceOf(resource) === workspaceId;

        if (own && changed.includes(responseNameOf(resource))) {
            fireAndForget(loadResponse(resource));
        }
    }
}

/**
 * Reads again what a change on disk made stale: the tree, the schemas if anything asked for them,
 * and the text of each open model or response that changed.
 */
export function refreshModels(workspaceId: string, changes: readonly ChangedEntity[]): void {
    const { texts, schemasOf } = modelsStore.getState();
    const changed = changes.flatMap(changedOf('model'));

    fireAndForget(loadModels(workspaceId));
    refreshResponses(workspaceId, changes);

    if (schemasOf === workspaceId) {
        fireAndForget(loadModelSchemas(workspaceId));
    }

    for (const resource of Object.keys(texts)) {
        const own = modelWorkspaceOf(resource) === workspaceId;

        if (own && changed.includes(modelNameOf(resource))) {
            fireAndForget(reloadModelText(resource));
        }
    }
}
