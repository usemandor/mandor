import {
    type CollectionItem,
    collectionItemFields,
    droppedKeysOf,
    keysLeftByRetype,
    parseCollectionItem,
    withResponseRefs,
} from '@mandor/schema';

import { documentOf } from '../disk/document-of.js';
import { documentTextWith } from '../disk/document-text.js';
import { parsedDocument } from '../disk/parsed-document.js';

/**
 * The text of an item file once `item` is written into it. The envelope goes at the top and the
 * body is flattened beside it, so the file reads as one thing and not as an item wrapping a
 * payload. Over an existing text the item is written inside its own document: comments, key
 * order and the keys this app does not understand survive. Over `null`, the file is new.
 *
 * A text that is not an item is a refusal: writing over it would destroy what it says. An item
 * whose file still says the kind it was read out of (an old request with a GraphQL body) takes out
 * the keys its current kind no longer has, and so does a message that changed its type; every
 * other key stays where it was.
 */
export function itemTextWith(text: string | null, item: CollectionItem): string {
    const read = parseCollectionItem(collectionItemFields(item));
    // An item read with its shared responses answered keeps only their names.
    const fields = collectionItemFields(withResponseRefs(read));

    if (text === null) {
        return documentTextWith(documentOf(fields), {});
    }

    const document = parsedDocument(text);

    const written = parseCollectionItem(document.toJS());
    const dropped =
        item.kind === written.kind
            ? []
            : [
                  ...droppedKeysOf(written.kind, written.body),
                  ...keysLeftByRetype(written.kind, item.kind),
              ];

    return documentTextWith(document, {
        ...Object.fromEntries(dropped.map((key) => [key, undefined])),
        ...fields,
    });
}
