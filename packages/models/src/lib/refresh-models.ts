import type { ChangedEntity } from '@mandor/schema';
import { fireAndForget } from '@mandor/shell';

import { modelsStore } from '../models-store.js';
import { loadModelSchemas } from './load-model-schemas.js';
import { reloadModelText } from './load-model-text.js';
import { loadModels } from './load-models.js';
import { modelNameOf, modelWorkspaceOf } from './model-resource.js';

/** The name of the model a change is of, when it is of a model. */
function changedModel(entity: ChangedEntity): string[] {
    if (entity.area !== 'model') {
        return [];
    }

    return [entity.name];
}

/**
 * Reads again what a change on disk made stale: the tree, the schemas if anything asked for them,
 * and the text of each open model that changed.
 */
export function refreshModels(workspaceId: string, changes: readonly ChangedEntity[]): void {
    const { texts, schemasOf } = modelsStore.getState();
    const changed = changes.flatMap(changedModel);

    fireAndForget(loadModels(workspaceId));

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
