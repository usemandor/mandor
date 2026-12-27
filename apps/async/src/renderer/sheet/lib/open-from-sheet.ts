import type { ErrorCode } from '@mandor/ipc';
import { type ConnectionTransport, parseResourceUri } from '@mandor/schema';
import { fireAndForget, selectGroupOfTab, shellStore } from '@mandor/shell';

import type { ComposedKind } from '../../composer/composed-kind.js';
import { COMPOSERS } from '../../composer/composers.js';
import { mountItem } from '../../composer/mount-item.js';
import { showTab } from '../../composer/show-tab.js';
import { deliverToNewConnection } from '../../outbound/deliver-to-new-connection.js';
import { outboundPort } from '../../outbound/outbound-registry.js';
import { settleSheetWrite } from './sheet-write-failures.js';

/** The item a sheet shows, and the tab the sheet is in. */
export type FromSheet = {
    kind: ComposedKind;
    name: string;
    resource: string;
    tabId: string;
};

type NewConnection = {
    connectionName: string;
    notify: (code: ErrorCode) => void;
    transport: ConnectionTransport;
};

/** Opens the connection, mounts the item on it and leaves the sheet, which has done its job. */
export async function openHere(
    from: FromSheet,
    connectionId: string,
    notify: (code: ErrorCode) => void,
): Promise<void> {
    const parts = parseResourceUri(from.resource);

    // A change that did not reach the file keeps the sheet where it can be seen.
    if (parts.scope !== 'workspace' || !(await settleSheetWrite(from.resource))) {
        return;
    }

    outboundPort()?.open(connectionId);
    const item = {
        connectionId,
        name: from.name,
        path: parts.path,
        resource: from.resource,
        workspaceId: parts.workspace,
    };

    await mountItem(from.kind, item, notify);
    closeSheet(from, connectionId);
}

/** The same, on a connection made for it. */
export async function openInNew(from: FromSheet, connection: NewConnection): Promise<void> {
    if (!(await settleSheetWrite(from.resource))) {
        return;
    }

    const connectionId = await deliverToNewConnection({
        ...connection,
        kind: from.kind,
        name: from.name,
        resource: from.resource,
    });

    if (connectionId !== null) {
        closeSheet(from, connectionId);
    }
}

/** A mount the reader turned down, or one that failed, puts the sheet back in front. */
function closeSheet({ kind, resource, tabId }: FromSheet, connectionId: string): void {
    if (COMPOSERS[kind].held(connectionId) !== resource) {
        showTab(tabId);

        return;
    }

    const shell = shellStore.getState();
    const groupId = selectGroupOfTab(shell, tabId);

    if (groupId !== null) {
        fireAndForget(shell.requestCloseTab(groupId, tabId));
    }
}
