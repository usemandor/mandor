import { EntityConflictMark, useTab } from '@mandor/shell';

import { modelEntity } from '../../lib/model-entity.js';
import { modelNameOf, modelWorkspaceOf } from '../../lib/model-resource.js';

/** The mark the tab of a model wears while its changes clash, the same one its row wears. */
export function ModelTabMark() {
    const { resource } = useTab();

    return (
        <EntityConflictMark
            entity={modelEntity(modelWorkspaceOf(resource), modelNameOf(resource))}
        />
    );
}
