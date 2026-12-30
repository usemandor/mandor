import { childPath, type CollectionItem, slugSchema } from '@mandor/schema';

import { holderOf } from './collection-level.js';
import { arrangeOrder } from './collection-order.js';
import { assertFreeName } from './free-name.js';
import { orderWith } from './ordered-names.js';
import { RootItemError } from './root-item-error.js';
import { writeItem } from './write-item.js';

/**
 * What the caller chose before the item existed: the id it is filed under, the kind of its leaf,
 * the name a person reads and, for one born with content, the rest of it. The id is main's to
 * draw, or an import's to carry over.
 */
export type NewCollectionItem = { id: string } & Pick<CollectionItem, 'kind' | 'name' | 'origin'> &
    Partial<Pick<CollectionItem, 'tags' | 'body'>>;

/**
 * Makes one item and answers with the path it took. It is written once, whole, and only then
 * listed in the order: a process cut between the two leaves the item that was asked for, never an
 * empty one. What a kind puts inside is of whoever registered that leaf; with none it is born
 * empty.
 */
export async function createCollectionItem(
    root: string,
    workspaceId: string,
    parent: string,
    item: NewCollectionItem,
): Promise<string> {
    const { id: chosen, tags = [], body = {}, ...said } = item;

    const id = slugSchema.parse(chosen);
    const path = childPath(parent, id);

    if (holderOf(parent) === 'root') {
        throw new RootItemError(path);
    }

    await assertFreeName(root, workspaceId, path);
    await writeItem(root, workspaceId, path, { ...said, tags, body });

    await arrangeOrder(root, workspaceId, parent, (order) => orderWith(order, id));

    return path;
}
