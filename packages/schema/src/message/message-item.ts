import type { MessageFields } from './message-fields.js';

/**
 * One reusable message of the collection, for a WebSocket. It has no destination: the connection
 * that is open puts it, and that is what keeps the same message good for every connection of the
 * workspace.
 */
export type MessageItem = MessageFields & {
    /**
     * Where the message goes inside the connection, when the transport has such a thing. It
     * takes a template —`{{tenant}}.pedidos.creado`— and it is absent until somebody names it.
     */
    channel?: string | undefined;
};
