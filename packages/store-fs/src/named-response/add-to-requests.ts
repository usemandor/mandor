import {
    type CollectionItem,
    effectiveItemKind,
    GRAPHQL_REQUEST_ITEM_KIND,
    namedResponses,
    parseCollectionItem,
    REQUEST_ITEM_KIND,
} from '@mandor/schema';

import { itemFile } from '../collection/collection-path.js';
import { itemTextWith } from '../collection/item-text-with.js';
import { walkCollections } from '../collection/walk-collections.js';
import { atomicWrite } from '../disk/atomic-write.js';
import { inGroups } from '../disk/in-groups.js';
import { parsedDocument } from '../disk/parsed-document.js';
import { readTextOrNull } from '../disk/read-text.js';

/** The kinds of item that answer with examples. */
const ANSWERING: ReadonlySet<string> = new Set([REQUEST_ITEM_KIND, GRAPHQL_REQUEST_ITEM_KIND]);

/** The requests that call the response since, and how many already did. */
export type ResponseAdded = { paths: string[]; had: number };

function isAt(path: string, under: string): boolean {
    return path === under || path.startsWith(`${under}/`);
}

/** The paths of the requests at or under a collection or folder. */
async function requestsUnder(root: string, workspaceId: string, under: string): Promise<string[]> {
    const [collection] = under.split('/');
    const { made } = await walkCollections<string[]>(
        root,
        workspaceId,
        {
            item: (path, item) =>
                ANSWERING.has(effectiveItemKind(item.kind, item.body)) ? [path] : null,
            level: (_, held) => held.flat(),
        },
        (name) => name === collection,
    );

    return made.flat().filter((path) => isAt(path, under));
}

/** The item with one more example: the call, after the ones it has. */
function calling(item: CollectionItem, name: string): CollectionItem {
    const held: unknown = item.body['examples'];
    const examples: unknown[] = Array.isArray(held) ? held : [];

    return { ...item, body: { ...item.body, examples: [...examples, { $ref: name }] } };
}

/** Writes the call into one request, and says whether it was not there already. */
async function called(file: string, name: string): Promise<boolean> {
    const text = await readTextOrNull(file);

    if (text === null) {
        return false;
    }

    const item = parseCollectionItem(parsedDocument(text).toJS());

    if (namedResponses(item).includes(name)) {
        return false;
    }

    await atomicWrite(file, itemTextWith(text, calling(item, name)));

    return true;
}

/**
 * Has every request at or under a collection or folder call a shared response. One that already
 * does stays as it is.
 */
export async function addResponseToRequests(
    root: string,
    workspaceId: string,
    name: string,
    under: string,
): Promise<ResponseAdded> {
    const paths = await requestsUnder(root, workspaceId, under);
    const written = await inGroups(paths, (path) =>
        called(itemFile(root, workspaceId, path), name),
    );
    const added = paths.filter((_, index) => written[index] === true);

    return { paths: added, had: paths.length - added.length };
}
