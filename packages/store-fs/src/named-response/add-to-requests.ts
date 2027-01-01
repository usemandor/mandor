import {
    type CollectionItem,
    effectiveItemKind,
    GRAPHQL_REQUEST_ITEM_KIND,
    GRPC_REQUEST_ITEM_KIND,
    namedResponses,
    parseCollectionItem,
    REQUEST_ITEM_KIND,
} from '@mandor/schema';

import { itemFile } from '../collection/collection-path.js';
import { itemTextWith } from '../collection/item-text-with.js';
import { walkCollections } from '../collection/walk-collections.js';
import { inGroups } from '../disk/in-groups.js';
import { parsedDocument } from '../disk/parsed-document.js';
import { readTextOrNull } from '../disk/read-text.js';
import { type FileText, landTexts } from '../import/land-texts.js';
import { LANDING_DISK, type LandingDisk } from '../import/landing-disk.js';

/** The kinds of item that answer with examples. */
const ANSWERING: ReadonlySet<string> = new Set([
    REQUEST_ITEM_KIND,
    GRAPHQL_REQUEST_ITEM_KIND,
    GRPC_REQUEST_ITEM_KIND,
]);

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

/** What one request is to say with the call in it; `null` when it has it already or is gone. */
async function withCallIn(file: string, name: string): Promise<FileText | null> {
    const text = await readTextOrNull(file);

    if (text === null) {
        return null;
    }

    const item = parseCollectionItem(parsedDocument(text).toJS());

    if (namedResponses(item).includes(name)) {
        return null;
    }

    return { file, text: itemTextWith(text, calling(item, name)) };
}

/**
 * Has every request at or under a collection or folder call a shared response, all of them or
 * none. One that already does stays as it is.
 */
export async function addResponseToRequests(
    root: string,
    workspaceId: string,
    { name, under }: { name: string; under: string },
    disk: LandingDisk = LANDING_DISK,
): Promise<ResponseAdded> {
    const paths = await requestsUnder(root, workspaceId, under);
    const texts = await inGroups(paths, (path) =>
        withCallIn(itemFile(root, workspaceId, path), name),
    );
    const added = paths.filter((_, index) => texts[index] !== null);

    await landTexts(
        root,
        texts.filter((text) => text !== null),
        disk,
    );

    return { paths: added, had: paths.length - added.length };
}
