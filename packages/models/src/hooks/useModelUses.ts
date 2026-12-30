import { use, useMemo } from 'react';

import { modelUseGroups, type UseGroup } from '../lib/model-use-groups.js';
import { ModelUseContext } from '../model-use-actions.js';
import { useModelSchemas } from './useModelSchemas.js';
import { useUsesOnDisk } from './useUsesOnDisk.js';

/** What uses a model, grouped. */
export function useModelUses(workspaceId: string, name: string): UseGroup[] {
    const schemas = useModelSchemas(workspaceId);
    const marks = use(ModelUseContext)?.unwrittenMarks;
    const { uses, tree } = useUsesOnDisk('model', workspaceId, name);

    return useMemo(
        () => modelUseGroups(uses, { tree, schemas, model: name, marks }),
        [uses, tree, schemas, name, marks],
    );
}
