import type { ErrorCode } from '@mandor/ipc';

import type { ConnectionFault } from '../../../activity/activity-entry.js';
import { activityStore } from '../../../activity/activity-store.js';
import { connectionsStore } from '../connections-store.js';
import { selectTransportFor } from '../selectors.js';

import { connectionFaultOf } from './connection-fault-entry.js';
import { openConnectionResource } from './open-connection-resource.js';

/** What a request main refused says of why. */
export type Refusal = { code: ErrorCode; answer?: string | undefined };

/**
 * A send or a request on a connection that did not go through: something that happened, so it
 * gets a line of its own on the timeline and in the console. The fault of the connection, why it
 * is not open, stays as it was.
 */
export function reportFailure(connectionId: string, { code, answer }: Refusal): void {
    const transport = selectTransportFor(connectionId)(connectionsStore.getState());
    const fault: ConnectionFault = { at: Date.now(), code, answer, transport };
    const resource = openConnectionResource(connectionId);

    connectionsStore.getState().tellFailure(connectionId, fault);

    if (resource !== undefined) {
        activityStore.getState().appendActivity(resource, [connectionFaultOf(fault)]);
    }
}
