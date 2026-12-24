import type { ItemOrigin } from '@mandor/schema';

/** What tells one source from another: the kind of document and the id it goes by. */
export function sourceKey(origin: ItemOrigin): string {
    return JSON.stringify([origin.kind, origin.sourceId]);
}
