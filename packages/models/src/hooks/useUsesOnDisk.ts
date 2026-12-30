import type { ModelUsed, Result } from '@mandor/ipc';
import type { CollectionNode } from '@mandor/schema';
import { bridge, fireAndForget } from '@mandor/shell';
import { useEffect, useState } from 'react';

import { useCallersChanged } from './useCallersChanged.js';

export type UsesOnDisk = { uses: ModelUsed[]; tree: CollectionNode[] };

type Read = UsesOnDisk & { asked: string };

type Asking = (workspaceId: string, name: string) => Promise<Result<ModelUsed[]>>;

const NOTHING: Read = { asked: '', uses: [], tree: [] };

const ASKING = {
    model: (workspaceId, name) => bridge.model.uses({ workspaceId, names: [name] }),
    response: (workspaceId, name) => bridge.response.uses({ workspaceId, names: [name] }),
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
    const changes = useCallersChanged(kind, workspaceId);
    const asked = `${workspaceId}/${name}`;

    useEffect(() => {
        let active = true;

        fireAndForget(
            Promise.all([
                ASKING[kind](workspaceId, name),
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
