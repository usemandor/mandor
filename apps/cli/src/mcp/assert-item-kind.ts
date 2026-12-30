import { type CollectionItem, effectiveItemKind } from '@mandor/schema';

/** The kind with the article it takes, for a sentence an agent reads: «an operation», «a note». */
function withArticle(kind: string): string {
    return /^[aeiou]/.test(kind) ? `an ${kind}` : `a ${kind}`;
}

/**
 * Refuses an item of another kind than the tool writes: a message never becomes a request. The
 * kind is the one the item reads as, so a request an old file saved with a GraphQL body is a
 * GraphQL request here too.
 */
export function assertKind(item: CollectionItem, kind: string, id: string): void {
    const read = effectiveItemKind(item.kind, item.body);

    if (read !== kind) {
        throw new Error(`"${id}" is ${withArticle(read)}, not ${withArticle(kind)}.`);
    }
}
