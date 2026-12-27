import type { ErrorCode } from '@mandor/ipc';
import { type ConnectionTransport, parseResourceUri } from '@mandor/schema';

import type { ComposedKind } from '../composer/composed-kind.js';
import { mountItem } from '../composer/mount-item.js';
import { outboundPort } from './outbound-registry.js';

type Delivery = {
    kind: ComposedKind;
    /** What the connection is called. */
    connectionName: string;
    /** What the item is called. */
    name: string;
    notify: (code: ErrorCode) => void;
    resource: string;
    transport: ConnectionTransport;
};

/**
 * Makes a connection and mounts the item on it. A connection just made has no url, so nothing is
 * sent: the item waits in the tab that opened, where the address is written and the send is one
 * press away. Answers the connection made, or nothing when none was.
 */
export async function deliverToNewConnection({
    connectionName,
    kind,
    name,
    notify,
    resource,
    transport,
}: Delivery): Promise<string | null> {
    const parts = parseResourceUri(resource);
    const target = await outboundPort()?.createTarget(transport, connectionName, notify);

    if (target === null || target === undefined || parts.scope !== 'workspace') {
        return null;
    }

    const item = {
        connectionId: target.id,
        name,
        path: parts.path,
        resource,
        workspaceId: parts.workspace,
    };

    await mountItem(kind, item, notify);

    return target.id;
}
