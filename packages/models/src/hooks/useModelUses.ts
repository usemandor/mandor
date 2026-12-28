import type { ModelUsed } from '@mandor/ipc';
import type { CollectionNode } from '@mandor/schema';
import { bridge, fireAndForget, useRepoChanged } from '@mandor/shell';
import { use, useEffect, useMemo, useState } from 'react';

import { modelUseGroups, type UseGroup } from '../lib/model-use-groups.js';
import { ModelUseContext } from '../model-use-actions.js';
import { useModelSchemas } from './useModelSchemas.js';

type Read = { asked: string; uses: ModelUsed[]; tree: CollectionNode[] };

const NOTHING: Read = { asked: '', uses: [], tree: [] };

/** The areas whose files can call a model. */
const CALLING: ReadonlySet<string> = new Set(['collections', 'connection', 'model']);

/**
 * What uses a model, grouped, read when its tab shows and again when a thing that can call it
 * changes on disk.
 */
export function useModelUses(workspaceId: string, name: string): UseGroup[] {
    const schemas = useModelSchemas(workspaceId);
    const marks = use(ModelUseContext)?.unwrittenMarks;
    const [read, setRead] = useState(NOTHING);
    const [changes, setChanges] = useState(0);
    const asked = `${workspaceId}/${name}`;

    useRepoChanged(
        (entity) =>
            CALLING.has(entity.area) &&
            'workspaceId' in entity &&
            entity.workspaceId === workspaceId,
        () => {
            setChanges((seen) => seen + 1);
        },
    );

    useEffect(() => {
        let active = true;

        fireAndForget(
            Promise.all([
                bridge.model.uses({ workspaceId, names: [name] }),
                bridge.collections.tree({ workspaceId }),
            ]).then(([uses, tree]) => {
                if (active && uses.ok && tree.ok) {
                    setRead({
                        asked: `${workspaceId}/${name}`,
                        uses: uses.value,
                        tree: tree.value,
                    });
                }
            }),
        );

        return () => {
            active = false;
        };
    }, [workspaceId, name, changes]);

    return useMemo(() => {
        const shown = read.asked === asked ? read : NOTHING;

        return modelUseGroups(shown.uses, { tree: shown.tree, schemas, model: name, marks });
    }, [read, asked, schemas, name, marks]);
}
