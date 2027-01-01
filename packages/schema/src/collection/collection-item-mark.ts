import { GRAPHQL_REQUEST_ITEM_KIND } from '../request/graphql-request-item-kind.js';
import { REQUEST_ITEM_KIND } from '../request/request-item-kind.js';
import { effectiveItemKind } from '../request/legacy-graphql-body.js';
import { GRPC_REQUEST_ITEM_KIND } from '../request/grpc-request-item-kind.js';
import { METHOD_PATTERN } from '../request/request-methods.js';
import { GRAPHQL_MARK, GRPC_MARK } from '../request/sendable-item-mark.js';
import type { CollectionItem } from './collection-item.js';
import { collectionItemEnvelopeSchema } from './collection-item-envelope-schema.js';
import { parseCollectionItem } from './parse-collection-item.js';

/** How each kind that wears a mark reads it off its body. */
const MARK_OF_KIND = new Map<string, (body: CollectionItem['body']) => unknown>([
    [REQUEST_ITEM_KIND, (body) => body['method']],
    [GRAPHQL_REQUEST_ITEM_KIND, () => GRAPHQL_MARK],
    [GRPC_REQUEST_ITEM_KIND, () => GRPC_MARK],
]);

/**
 * The short word an item wears beside its name in the tree, read off its body by its kind: the
 * method of a request, `GQL` or `GRPC` for the others. The tree carries it so a row can say it
 * without opening the file; a kind that wears none, or a body that does not say a valid one,
 * leaves it out.
 */
export function collectionItemMark(item: CollectionItem): string | undefined {
    const mark = MARK_OF_KIND.get(item.kind)?.(item.body);

    return typeof mark === 'string' && METHOD_PATTERN.test(mark) ? mark : undefined;
}

/** The mark by the kind the item reads as, which an old file may not be filed under. */
export function effectiveItemMark(item: CollectionItem): string | undefined {
    return collectionItemMark({ ...item, kind: effectiveItemKind(item.kind, item.body) });
}

/** The mark of a file read as it is, without refusing one that holds no item. */
export function itemFileMark(input: unknown): string | undefined {
    const item = collectionItemEnvelopeSchema.safeParse(input).success;

    return item ? collectionItemMark(parseCollectionItem(input)) : undefined;
}
