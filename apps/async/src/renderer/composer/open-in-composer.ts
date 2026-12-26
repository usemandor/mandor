import { collectionStore, nodeAt } from '@mandor/collections';
import { leavesOf } from '@mandor/ipc';
import { parseResourceUri } from '@mandor/schema';
import { fireAndForget, shellStore } from '@mandor/shell';

import { outboundPort } from '../outbound/outbound-registry.js';
import type { ComposedKind } from './composed-kind.js';
import { COMPOSERS } from './composers.js';
import { connectionFor } from './connection-for.js';
import { mountItem } from './mount-item.js';

/**
 * Async sends from its connections what the collection holds: opening an item mounts it on the
 * connection that can send it instead of opening a tab of its own. Says no when no open
 * connection takes it, and the caller opens the tab it always did.
 */
export function openInComposer(kind: ComposedKind, resource: string): boolean {
    const parts = parseResourceUri(resource);

    if (parts.scope !== 'workspace') {
        return false;
    }

    const node = nodeAt(collectionStore.getState().nodes, parts.path);

    if (node?.kind !== 'item') {
        return false;
    }

    const shell = shellStore.getState();
    const connectionId = connectionFor({
        activeGroupId: shell.activeGroupId,
        groups: leavesOf(shell.grid),
        held: COMPOSERS[kind].held,
        kind,
        recent: shell.recentTabs,
        resource,
        targets: outboundPort()?.targets() ?? [],
    });

    if (connectionId === undefined) {
        return false;
    }

    fireAndForget(
        mountItem(kind, {
            connectionId,
            name: node.name,
            path: parts.path,
            resource,
            workspaceId: parts.workspace,
        }),
    );

    return true;
}
