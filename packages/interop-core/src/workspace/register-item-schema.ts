import type { CollectionItem } from '@mandor/schema';

import { claimPayloadSchema } from '../ir/claim-payload-schema.js';
import type { InteropPayloadSchema } from '../ir/interop-document.js';

/**
 * Registers the schema the item embeds under the name its message answers to, and says the name
 * it got; nothing for an item with no schema.
 */
export function registerItemSchema(
    item: CollectionItem,
    schemas: Record<string, InteropPayloadSchema>,
): string | undefined {
    const schema = item.body['schema'];
    const name =
        typeof item.body['messageName'] === 'string' ? item.body['messageName'] : item.name;

    if (typeof schema !== 'string' || schema === '') {
        return undefined;
    }

    return claimPayloadSchema(schemas, name, { text: schema, extras: {} });
}
