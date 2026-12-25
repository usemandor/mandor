import { collectionStore, itemPartsOf, itemResource } from '@mandor/collections';
import type { ChangedEntity, CollectionNode } from '@mandor/schema';
import {
    fireAndForget,
    listenRepoChanges,
    originName,
    selectOpenResources,
    shellStore,
} from '@mandor/shell';

import { registerInboundSchemas } from '../../../activity/inbound-schema.js';
import type { MessageKind } from '../../../composer/composed-kind.js';
import { onItemWritten } from '../../../composer/item-written.js';
import { messagesStore } from '../messages-store.js';
import type { HeldMessage } from './held-message.js';
import { loadMessage } from './load-message.js';
import { MESSAGE_KINDS } from './message-kinds.js';
import { reloadMessage } from './reload-message.js';

/**
 * Teaches the activity timeline which message owns a channel or an event, and what schema it
 * carries. An event the transport named is looked for among the Socket.IO messages, and a
 * channel the payload names among the others. Only the messages of the workspace in front
 * answer, those of another stay held and say nothing here. They are read on demand —
 * the first inbound frame of a channel pays one read per message until the channel answers — and
 * what was read stays in the store, so the second frame of the same channel asks nothing. One no
 * message declares is remembered as silence until the tree changes, an item is written or a file
 * changes on disk; a search that one of those caught halfway looked at the old tree, so it is not
 * remembered. A message held whose file changed on disk is let go of, or read again if a tab
 * shows it.
 */
export function registerMessageSchemas(): () => void {
    const missing = new Set<string>();
    let changes = 0;

    function forget(): void {
        changes += 1;
        missing.clear();
    }

    const stops = [
        collectionStore.subscribe((state, before) => {
            if (state.nodes !== before.nodes) {
                forget();
            }
        }),
        onItemWritten(forget),
        listenRepoChanges((touched) => {
            if (touched.some(touchesItems)) {
                forget();
                refreshHeld(touched);
            }
        }),
        registerInboundSchemas({
            schemaForChannel: async (channel, named) => {
                const kind: MessageKind = named ? 'socketio' : 'message';
                const workspaceId = shellStore.getState().activeWorkspaceId ?? '';
                const asked = `${workspaceId}:${kind}:${channel}`;
                const loaded = answering(workspaceId, kind, channel);

                if (loaded !== undefined) {
                    return loaded.schema;
                }

                if (missing.has(asked)) {
                    return undefined;
                }

                const before = changes;
                const read = await readUntil(workspaceId, kind, channel);

                if (read === undefined && changes === before) {
                    missing.add(asked);
                }

                return read?.schema;
            },
        }),
    ];

    return () => {
        for (const stop of stops) {
            stop();
        }
    };
}

/** A change of one item, or of the whole repo, which does not say what it touched. */
function touchesItems({ area }: ChangedEntity): boolean {
    return area === 'collections' || area === 'repo';
}

function touches(entity: ChangedEntity, resource: string): boolean {
    const parts = itemPartsOf(resource);

    if (entity.area === 'repo') {
        return true;
    }

    return (
        entity.area === 'collections' &&
        entity.workspaceId === parts?.workspaceId &&
        entity.path === parts.path
    );
}

/** Only the messages whose file changed: one no tab shows is read again when it is asked for. */
function refreshHeld(changes: readonly ChangedEntity[]): void {
    const { messages, reading, forget } = messagesStore.getState();
    const shown = new Set(selectOpenResources(shellStore.getState()));
    const held = [...new Set([...Object.keys(messages), ...reading])];

    for (const resource of held.filter((each) => changes.some((change) => touches(change, each)))) {
        if (shown.has(resource)) {
            fireAndForget(reloadMessage(resource));
        } else {
            forget(resource);
        }
    }
}

function answers(message: HeldMessage | undefined, kind: MessageKind, channel: string): boolean {
    return message?.kind === kind && MESSAGE_KINDS[kind].address(message) === channel;
}

/** The message of the workspace already read that owns the channel. */
function answering(
    workspaceId: string,
    kind: MessageKind,
    channel: string,
): HeldMessage | undefined {
    const held = Object.entries(messagesStore.getState().messages).find(
        ([resource, message]) =>
            itemPartsOf(resource)?.workspaceId === workspaceId && answers(message, kind, channel),
    );

    return held?.[1];
}

/** Reads the messages of the kind one by one until one owns the channel. */
async function readUntil(
    workspaceId: string,
    kind: MessageKind,
    channel: string,
): Promise<HeldMessage | undefined> {
    for (const path of pathsOf(collectionStore.getState().nodes, kind)) {
        const resource = itemResource(originName(), workspaceId, path);

        await loadMessage(resource);

        const message = messagesStore.getState().messages[resource];

        if (answers(message, kind, channel)) {
            return message;
        }
    }

    return undefined;
}

function pathsOf(nodes: readonly CollectionNode[], kind: MessageKind): string[] {
    return nodes.flatMap((node) => {
        if (node.kind !== 'item') {
            return pathsOf(node.children, kind);
        }

        return node.itemKind === kind ? [node.path] : [];
    });
}
