import type { CollectionItem } from '../collection/collection-item.js';
import { parseWith } from '../format/parse-with.js';
import type { SocketIoMessageItem } from './socketio-message-item.js';
import { socketIoMessageItemSchema } from './socketio-message-item-schema.js';

/** Reads the Socket.IO message inside one item of the collection. */
export function parseSocketIoMessageItem(item: CollectionItem): SocketIoMessageItem {
    return parseWith(socketIoMessageItemSchema, { ...item.body, name: item.name });
}
