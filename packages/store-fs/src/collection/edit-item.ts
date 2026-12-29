import { type CollectionItem, parseCollectionItem } from '@mandor/schema';

import { atomicWrite } from '../disk/atomic-write.js';
import { contentHashOf } from '../disk/content-hash.js';
import { orRefusal } from '../disk/or-refusal.js';
import { parsedDocument } from '../disk/parsed-document.js';
import type { Hashed } from '../disk/read-hashed.js';
import { unchangedText } from '../disk/unchanged-text.js';
import { itemFile } from './collection-path.js';
import { withResponsesOnDisk } from '../named-response/read-response.js';
import { itemTextWith } from './item-text-with.js';

/** An edit made from a read: the hash of the text read, and what the item becomes from it. */
export type ItemEdit = {
    expectedHash: string;
    change: (item: CollectionItem) => CollectionItem;
};

/**
 * Edits an item that must still say what its editor read, inside its own document: comments and
 * keys nobody here understands survive. A file another process saved since is a refusal and
 * stays as that process left it. Answers the item written and the hash of its new text, which is
 * what the next edit hands back.
 */
export async function editItem(
    root: string,
    workspaceId: string,
    path: string,
    edit: ItemEdit,
): Promise<Hashed<CollectionItem>> {
    const file = itemFile(root, workspaceId, path);
    const text = await unchangedText(file, edit.expectedHash);
    const item = orRefusal(file, () => parseCollectionItem(parsedDocument(text).toJS()));
    const next = itemTextWith(text, edit.change(item));

    await atomicWrite(file, next);

    const written = parseCollectionItem(parsedDocument(next).toJS());

    return {
        value: await withResponsesOnDisk(root, workspaceId, written),
        hash: contentHashOf(next),
    };
}
