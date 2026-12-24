import type { ErrorCode, WsState } from '@mandor/ipc';
import type { Connection, ConnectionTransport } from '@mandor/schema';
import { selectGroupOfTab, settlePendingWrites, shellStore } from '@mandor/shell';

import { asyncBridge } from '../../../app/async-bridge.js';
import type {
    OutboundFrame,
    OutboundOperation,
    OutboundPort,
    OutboundTarget,
} from '../../../outbound/outbound-port.js';
import { connectionsStore } from '../connections-store.js';

import { openConnection } from './open-connection.js';
import { openSocket } from './open-socket.js';
import { sendMessage } from './send-message.js';
import { startConnection } from './start-connection.js';

/** A socket on its way up is as good as one that is up: what is sent through it will go. */
function isLive(state: WsState | undefined): boolean {
    return state === 'open' || state === 'connecting';
}

function targetOf(connection: Connection): OutboundTarget {
    return {
        // Nobody above the connection: the one that chose none resolves nothing.
        environmentId: connection.environmentId,
        id: connection.id,
        live: isLive(connectionsStore.getState().states[connection.id]),
        name: connection.name,
        transport: connection.transport,
        url: connection.url,
    };
}

function listTargets(): OutboundTarget[] {
    const targets = connectionsStore.getState().connections.map(targetOf);

    return [...targets.filter((each) => each.live), ...targets.filter((each) => !each.live)];
}

function subscribeTargets(listener: () => void): () => void {
    return connectionsStore.subscribe(() => {
        listener();
    });
}

/**
 * The connection a frame is meant for and the workspace it lives in, with its socket up: a
 * connection that is down is opened first, because choosing it is choosing to open it, and one with
 * no tab gets one in front, so its socket and its traffic are on screen. Nothing when it is not
 * here or the socket refused to come up — the refusal is already on the connection.
 */
async function liveConnection(
    targetId: string,
): Promise<{ connection: Connection; workspaceId: string } | null> {
    const connection = connectionsStore.getState().connections.find((each) => each.id === targetId);
    const workspaceId = shellStore.getState().activeWorkspaceId;

    if (connection === undefined || workspaceId === null) {
        return null;
    }

    const live = isLive(connectionsStore.getState().states[targetId]);

    if (selectGroupOfTab(shellStore.getState(), targetId) === null) {
        openConnection(connection, { workspaceId });
    }

    if (!live && !(await openSocket(connection, { workspaceId }))) {
        return null;
    }

    return { connection, workspaceId };
}

async function sendThrough(targetId: string, frame: OutboundFrame): Promise<void> {
    const ready = await liveConnection(targetId);

    if (ready === null) {
        return;
    }

    await sendMessage({
        connectionId: targetId,
        event: frame.event,
        origin: frame.origin,
        itemPath: frame.itemPath,
        template: frame.template,
        workspaceId: ready.workspaceId,
        ...(frame.schema === undefined ? {} : { schema: frame.schema }),
        ...(frame.asJson === true ? { asJson: true } : {}),
    });
}

async function startThrough(targetId: string, operation: OutboundOperation): Promise<boolean> {
    const ready = await liveConnection(targetId);

    if (ready === null) {
        return false;
    }

    // Main reads the variables from disk: what was typed a moment ago has to reach it first.
    await settlePendingWrites();

    const result = await asyncBridge.ws.operationStart({
        block: operation.block,
        connectionId: targetId,
        itemPath: operation.itemPath,
        operationId: operation.operationId,
        origin: operation.origin,
        workspaceId: ready.workspaceId,
    });

    if (!result.ok) {
        connectionsStore.getState().setConnectionError(targetId, result.error.code);
    }

    return result.ok;
}

async function createTarget(
    transport: ConnectionTransport,
    name: string,
    notify: (code: ErrorCode) => void,
): Promise<OutboundTarget | null> {
    const workspaceId = shellStore.getState().activeWorkspaceId;
    const connection = await startConnection({
        name,
        notify,
        scope: workspaceId === null ? null : { workspaceId },
        transport,
    });

    return connection === null ? null : targetOf(connection);
}

function openTarget(targetId: string): void {
    const connection = connectionsStore.getState().connections.find((each) => each.id === targetId);
    const workspaceId = shellStore.getState().activeWorkspaceId;

    if (connection !== undefined && workspaceId !== null) {
        openConnection(connection, { workspaceId });
    }
}

/**
 * How a frame written anywhere in this app reaches a socket. The feature that wrote it never
 * learns what a connection is, and this one never learns what wrote the frame.
 */
export function connectionOutbound(): OutboundPort {
    return {
        createTarget,
        open: openTarget,
        send: sendThrough,
        startOperation: startThrough,
        subscribe: subscribeTargets,
        targets: listTargets,
    };
}
