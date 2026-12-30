import { use, useMemo } from 'react';

import { modelUseGroups, type UseGroup } from '../lib/model-use-groups.js';
import { ModelUseContext } from '../model-use-actions.js';
import { useUsesOnDisk } from './useUsesOnDisk.js';

const NO_SCHEMAS: ReadonlyMap<string, string> = new Map();

/** The requests that call the group are listed by name: a press goes to the request, not to a part. */
function withoutPlaces(groups: UseGroup[]): UseGroup[] {
    return groups.map((group) => ({
        ...group,
        lines: group.lines.map((line) => ({ ...line, places: [] })),
    }));
}

/** The requests that call a shared response, under their collection. */
export function useResponseUses(workspaceId: string, name: string): UseGroup[] {
    const marks = use(ModelUseContext)?.unwrittenMarks;
    const { uses, tree } = useUsesOnDisk('response', workspaceId, name);

    return useMemo(() => {
        const facts = { tree, schemas: NO_SCHEMAS, model: name, marks };

        return withoutPlaces(modelUseGroups(uses, facts));
    }, [uses, tree, name, marks]);
}
