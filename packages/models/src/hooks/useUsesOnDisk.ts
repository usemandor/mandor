import type { ModelUsed, Result } from '@mandor/ipc';
import type { CollectionNode } from '@mandor/schema';
import { bridge, fireAndForget, useRepoChanged } from '@mandor/shell';
import { useEffect, useState } from 'react';

export type UsesOnDisk = { uses: ModelUsed[]; tree: CollectionNode[] };

type Read = UsesOnDisk & { asked: string };

type Asking = {
    /** The areas whose files can call a component of the kind. */
    areas: ReadonlySet<string>;
    ask: (workspaceId: string, name: string) => Promise<Result<ModelUsed[]>>;
};

const NOTHING: Read = { asked: '', uses: [], tree: [] };

const ASKING = {
    model: {
        areas: new Set(['collections', 'connection', 'model', 'response']),
        ask: (workspaceId, name) => bridge.model.uses({ workspaceId, names: [name] }),
    },
    response: {
        areas: new Set(['collections']),
        ask: (workspaceId, name) => bridge.response.uses({ workspaceId, names: [name] }),
    },
} satisfies Record<string, Asking>;

/**
 * Who calls a component, and the tree that places them: read when its tab shows and again when a
 * thing that can call it changes on disk. Empty while another one is being read.
 */
export function useUsesOnDisk(
    kind: keyof typeof ASKING,
    workspaceId: string,
    name: string,
): UsesOnDisk {
    const [read, setRead] = useState(NOTHING);
    const [changes, setChanges] = useState(0);
    const asked = `${workspaceId}/${name}`;

    useRepoChanged(
        (entity) =>
            ASKING[kind].areas.has(entity.area) &&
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
                ASKING[kind].ask(workspaceId, name),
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
    }, [kind, workspaceId, name, changes]);

    return read.asked === asked ? read : NOTHING;
}
