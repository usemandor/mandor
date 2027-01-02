import type { CollectionItem } from '../collection/collection-item.js';
import { parseWith } from '../format/parse-with.js';
import type { StompMessageItem } from './stomp-message-item.js';
import { stompMessageItemSchema } from './stomp-message-item-schema.js';

/** Reads the STOMP message inside one item of the collection. */
export function parseStompMessageItem(item: CollectionItem): StompMessageItem {
    return parseWith(stompMessageItemSchema, { ...item.body, name: item.name });
}
