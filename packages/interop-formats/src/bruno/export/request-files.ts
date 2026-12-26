import { claimStem, type FormatFile } from '@mandor/interop-core';
import { type CollectionItem, isSentOverHttp } from '@mandor/schema';

import { requestDocumentOf } from './request-document.js';

/** A file of the collection, before it is told which document it is part of. */
export type BrunoFile = Pick<FormatFile, 'path' | 'document'>;

/** The directory the files go to: its path from the root of the collection, and the names taken. */
export type Directory = { path: string; taken: string[] };

/**
 * One file per request, named after it and numbered from `first`, the way Bruno lists them.
 * `first` is where the first stands among what the directory holds. The other kinds have no place
 * in Bruno.
 */
export function requestFilesOf(
    items: readonly CollectionItem[],
    directory: Directory,
    first: number,
): BrunoFile[] {
    const prefix = directory.path === '' ? '' : `${directory.path}/`;

    return items
        .filter((item) => isSentOverHttp(item.kind))
        .map((item, index) => ({
            path: `${prefix}${claimStem(item.name, directory.taken, 'request', '.yml')}.yml`,
            document: requestDocumentOf(item, first + index),
        }));
}
