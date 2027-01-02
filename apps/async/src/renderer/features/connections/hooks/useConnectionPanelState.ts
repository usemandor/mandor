import type { ResourceUri } from '@mandor/schema';
import { useStore } from 'zustand';

import { useActivityStore } from '../../../activity/hooks/useActivityStore.js';
import { selectActivityFor } from '../../../activity/select-activity-for.js';
import { connectionDefaultsStore } from '../connection-defaults-store.js';
import { selectConnectionStateFor, selectFaultFor, selectOpenedAtFor } from '../selectors.js';
import { elsewhereOf } from '../lib/dialed-target.js';
import { isLive } from '../lib/live-state.js';
import { timelineWithFault } from '../lib/timeline-with-fault.js';
import { useConnectionEnvironmentId } from './useConnectionEnvironmentId.js';
import { useConnectionsStore } from './useConnectionsStore.js';

/**
 * What the panel reads of the window. `dialedElsewhere` says what the live socket was dialed with
 * when the document says something else now, and which part differs: nothing when it was not
 * edited, and nothing while there is no socket to be wrong about. The address is the template as
 * written, never what it resolves to.
 */
export function useConnectionPanelState(connectionId: string, resource: ResourceUri) {
    const connection = useConnectionsStore((state) =>
        state.connections.find((entry) => entry.id === connectionId),
    );
    const wsState = useConnectionsStore((state) => selectConnectionStateFor(connectionId)(state));
    const entries = useActivityStore((state) => selectActivityFor(resource)(state));
    const fault = useConnectionsStore((state) => selectFaultFor(connectionId)(state));
    const openedAt = useConnectionsStore((state) => selectOpenedAtFor(connectionId)(state));
    const dialed = useConnectionsStore((state) => state.dialed[connectionId]);
    const defaults = useStore(connectionDefaultsStore, (state) => state.defaults);
    const environmentId = useConnectionEnvironmentId(connection);
    const dialedElsewhere =
        connection !== undefined && dialed !== undefined && isLive(wsState)
            ? elsewhereOf(dialed, connection, environmentId, defaults)
            : undefined;

    // The timeline is what the panel shows of both stores: the buffer plus the fault standing
    // where it happened, so the panel never assembles the two halves itself.
    return {
        connection,
        dialedElsewhere,
        entries,
        fault,
        openedAt,
        timeline: timelineWithFault(entries, fault),
        wsState,
    };
}
