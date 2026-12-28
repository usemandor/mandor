import type { CollectionNode } from '@mandor/schema';
import { join, sep } from 'node:path';

import { contentHashOf } from '../disk/content-hash.js';
import { COLLECTION_EXTENSION } from './collection-path.js';
import type { KeptMakes } from './walk-collections.js';

/**
 * The node of an item, with the mark of the text it was made from and, once its file has stood
 * for a while, the stamp that file had.
 */
type Listed = { mark: string; node: CollectionNode; stamp?: string | undefined };

/** By item path, what was listed of one collection. */
type Items = Map<string, Listed>;

/** Of the one workspace listed last, by collection: a window shows one at a time. */
let held = { directory: '', collections: new Map<string, Items>() };

/** How many times it was all let go: a listing begun before the last one keeps nothing. */
let released = 0;

/** One listing of a workspace: the nodes it can take as they were, and what it leaves kept. */
export type NodeListing = {
    items: KeptMakes<CollectionNode>;
    /** Keeps what was met in the collections read, and of the others only the ones that stand. */
    settle: (standing: readonly string[], wasRead: (name: string) => boolean) => void;
};

/** What is kept of the workspace whose collections live at `directory`. */
function keptOf(directory: string): Map<string, Items> {
    return held.directory === directory ? held.collections : new Map<string, Items>();
}

function collectionOf(path: string): string {
    return path.slice(0, path.indexOf('/'));
}

function note(collections: Map<string, Items>, path: string, listed: Listed): void {
    const name = collectionOf(path);
    const items = collections.get(name) ?? new Map<string, Listed>();

    collections.set(name, items.set(path, listed));
}

/**
 * Keeps the node of each item of a workspace while its file is the same, so listing it again
 * reads and parses only what changed. A file is read every time until it has stood for a while,
 * and again once its stamp is another: one edited from anywhere is never shown as it was. Only
 * the node is kept, never the item with its bodies.
 */
export function nodeListingOf(directory: string): NodeListing {
    const before = keptOf(directory);
    const met = new Map<string, Items>();
    const since = released;

    return {
        items: {
            unwritten: (path, stamp) => {
                const listed = before.get(collectionOf(path))?.get(path);

                if (listed?.stamp !== stamp) {
                    return undefined;
                }

                note(met, path, listed);

                return listed.node;
            },
            trust: (path, stamp) => {
                const listed = met.get(collectionOf(path))?.get(path);

                if (listed !== undefined) {
                    listed.stamp = stamp;
                }
            },
            of: (path, text) => {
                const listed = before.get(collectionOf(path))?.get(path);

                if (listed?.mark !== contentHashOf(text)) {
                    return undefined;
                }

                note(met, path, listed);

                return listed.node;
            },
            keep: (path, text, node) => {
                // A string cut out of the text of a file holds that whole text: these do not.
                const own = structuredClone(node);

                note(met, path, { mark: contentHashOf(text), node: own });

                return own;
            },
        },
        settle: (standing, wasRead) => {
            if (since !== released) {
                return;
            }

            const now = keptOf(directory);
            const collections = new Map<string, Items>();

            for (const name of standing) {
                const items = wasRead(name) ? met.get(name) : now.get(name);

                if (items !== undefined) {
                    collections.set(name, items);
                }
            }

            held = { directory, collections };
        },
    };
}

/**
 * Reads again, whatever their stamps say, the files somebody else was seen writing. Told a
 * folder, all the files in it.
 */
export function distrustListed(paths: readonly string[]): void {
    const isNamed = (file: string): boolean =>
        paths.some((path) => file === path || file.startsWith(`${path}${sep}`));

    for (const items of held.collections.values()) {
        distrustNamed(items, isNamed);
    }
}

function distrustNamed(items: Items, isNamed: (file: string) => boolean): void {
    for (const [item, listed] of items) {
        if (isNamed(`${join(held.directory, item)}${COLLECTION_EXTENSION}`)) {
            listed.stamp = undefined;
        }
    }
}

/** Lets go of every node kept: the origin or the workspace they belong to is left. */
export function forgetListedItems(): void {
    released += 1;
    held = { directory: '', collections: new Map() };
}
