import { collectionStore, itemResource } from '@mandor/collections';
import type { CollectionNode } from '@mandor/schema';
import { originName, shellStore } from '@mandor/shell';

import { registerInboundSchemas } from '../../../activity/inbound-schema.js';
import type { MessageKind } from '../../../composer/composed-kind.js';
import { onItemWritten } from '../../../composer/item-written.js';
import { messagesStore } from '../messages-store.js';
import type { HeldMessage } from './held-message.js';
import { loadMessage } from './load-message.js';
import { MESSAGE_KINDS } from './message-kinds.js';

/**
 * Teaches the activity timeline which message owns a channel or an event, and what schema it
 * carries. An event the transport named is looked for among the Socket.IO messages, and a
 * channel the payload names among the others. The messages of the workspace are read on demand —
 * the first inbound frame of a channel pays one read per message until the channel answers — and
 * what was read stays in the store, so the second frame of the same channel asks nothing. One no
 * message declares is remembered as silence until the tree changes or an item is written; a
 * search that one of those caught halfway looked at the old tree, so it is not remembered.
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
        registerInboundSchemas({
            schemaForChannel: async (channel, named) => {
                const kind: MessageKind = named ? 'socketio' : 'message';
                const asked = `${kind}:${channel}`;
                const loaded = answering(kind, channel);

                if (loaded !== undefined) {
                    return loaded.schema;
                }

                if (missing.has(asked)) {
                    return undefined;
                }

                const before = changes;
                const read = await readUntil(kind, channel);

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

function answers(message: HeldMessage | undefined, kind: MessageKind, channel: string): boolean {
    return message?.kind === kind && MESSAGE_KINDS[kind].address(message) === channel;
}

/** The message already read that owns the channel. */
function answering(kind: MessageKind, channel: string): HeldMessage | undefined {
    return Object.values(messagesStore.getState().messages).find((message) =>
        answers(message, kind, channel),
    );
}

/** Reads the messages of the kind one by one until one owns the channel. */
async function readUntil(kind: MessageKind, channel: string): Promise<HeldMessage | undefined> {
    for (const path of pathsOf(collectionStore.getState().nodes, kind)) {
        const resource = resourceOf(path);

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

function resourceOf(path: string): string {
    const workspaceId = shellStore.getState().activeWorkspaceId ?? '';

    return itemResource(originName(), workspaceId, path);
}
