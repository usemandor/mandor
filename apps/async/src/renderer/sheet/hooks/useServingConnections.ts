import { leavesOf } from '@mandor/ipc';
import { useShellStore } from '@mandor/shell';
import { useSyncExternalStore } from 'react';

import type { ComposedKind } from '../../composer/composed-kind.js';
import { COMPOSERS } from '../../composer/composers.js';
import { connectionsFor } from '../../composer/connection-for.js';
import type { OutboundTarget } from '../../outbound/outbound-port.js';
import {
    outboundPort,
    outboundRevision,
    subscribeOutbound,
} from '../../outbound/outbound-registry.js';

/** The connections of the workspace that can send the item, in the order one would be chosen. */
export function useServingConnections(kind: ComposedKind, resource: string): OutboundTarget[] {
    useSyncExternalStore(subscribeOutbound, outboundRevision);

    const activeGroupId = useShellStore((state) => state.activeGroupId);
    const grid = useShellStore((state) => state.grid);
    const recent = useShellStore((state) => state.recentTabs);
    const targets = outboundPort()?.targets() ?? [];
    const ids = connectionsFor({
        activeGroupId,
        groups: leavesOf(grid),
        held: COMPOSERS[kind].held,
        kind,
        recent,
        resource,
        targets,
    });

    return ids.flatMap((id) => targets.filter((target) => target.id === id));
}
