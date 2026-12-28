import { readFile, stat } from 'node:fs/promises';
import { extname, join, relative, sep } from 'node:path';

import type { CollectionSearchFound, CollectionSearchHit } from '@mandor/ipc';
import { formatResourceUri, MIB_BYTES } from '@mandor/schema';
import {
    collectionFilePlace,
    docParts,
    entriesOrNone,
    isMissing,
    workspaceDir,
} from '@mandor/store-fs';

import { limitsInForce } from '../limits/limits-in-force.js';

/** Files read at once: enough to keep the disk busy, few enough to hold little in memory. */
const READ_BATCH = 16;
const SEARCHED_EXTENSIONS = new Set(['.md', '.yaml', '.yml']);

/**
 * The text of a file a query is held against, by what the file is. A doc shows the window its
 * body and not the front matter that carries its title, so the lines are counted in the body: a
 * hit has to land on the line the editor draws.
 */
const SEARCHED_TEXT: Record<CollectionSearchHit['source'], (text: string) => string> = {
    doc: (text) => docParts(text).body,
    folder: (text) => text,
    item: (text) => text,
};

/**
 * The lines of the docs and items of a workspace that hold the query. The files are read a few
 * at a time and the search stops once it has as many lines as the settings list, so a workspace
 * of thousands of files neither opens them all at once nor sends every line of them to the window.
 * A file past the size the settings search is left out, and counted. A pull or a delete may land
 * while it runs: what is no longer there contributes no lines.
 */
export async function searchWorkspaceContent(
    root: string,
    request: { repo: string; workspaceId: string; query: string; signal?: AbortSignal },
): Promise<CollectionSearchFound> {
    const base = workspaceDir(root, request.workspaceId);
    const files = await searchableFiles(base, request.signal);
    const { searchFileMb, searchResults } = limitsInForce();
    const maxBytes = searchFileMb * MIB_BYTES;
    const read: FileHits[] = [];
    let lines = 0;

    for (let start = 0; start < files.length && lines < searchResults; start += READ_BATCH) {
        const batch = await Promise.all(
            files
                .slice(start, start + READ_BATCH)
                .map((file) => hitsInFile({ base, file, maxBytes, ...request })),
        );

        read.push(...batch);
        lines += batch.reduce((sum, hits) => sum + (hits?.length ?? 0), 0);
    }

    return {
        hits: read.flatMap((hits) => hits ?? []).slice(0, searchResults),
        skipped: read.filter((hits) => hits === null).length,
        truncated: lines > searchResults || read.length < files.length,
    };
}

async function searchableFiles(directory: string, signal?: AbortSignal): Promise<string[]> {
    signal?.throwIfAborted();
    const entries = await entriesOrNone(directory);
    const files: string[] = [];

    for (const entry of entries) {
        signal?.throwIfAborted();

        if (entry.name === '.mandor') {
            continue;
        }

        const path = join(directory, entry.name);

        if (entry.isDirectory()) {
            files.push(...(await searchableFiles(path, signal)));

            continue;
        }

        // A link is not followed: a repo that came from elsewhere could point one at any file
        // of this machine.
        if (entry.isFile() && SEARCHED_EXTENSIONS.has(extname(entry.name))) {
            files.push(path);
        }
    }

    return files;
}

type SearchFile = {
    base: string;
    file: string;
    repo: string;
    workspaceId: string;
    query: string;
    maxBytes: number;
    signal?: AbortSignal;
};

/** A file listed and taken away before it was read. */
const GONE = Symbol('gone');

/** The lines one file holds; `null` for a file too heavy to look into. */
type FileHits = CollectionSearchHit[] | null;

async function hitsInFile(search: SearchFile): Promise<FileHits> {
    const place = resourcePlace(search.base, search.file);
    const query = search.query.toLocaleLowerCase();

    search.signal?.throwIfAborted();

    // Only what the window can open is read, and only up to the size the settings search.
    if (place === null) {
        return [];
    }

    const note = await noteText(search.file, search.maxBytes);

    if (note === null) {
        return null;
    }

    if (note === GONE) {
        return [];
    }

    const text = SEARCHED_TEXT[place.source](note);

    return text.split(/\r?\n/u).flatMap((line, index) => {
        if (!line.toLocaleLowerCase().includes(query)) {
            return [];
        }

        const resource = formatResourceUri({
            scope: 'workspace',
            repo: search.repo,
            workspace: search.workspaceId,
            kind: place.source,
            path: place.path,
        });

        return [{ line: index + 1, resource, source: place.source }];
    });
}

/** The text of a file up to that size: `null` when it is bigger, `GONE` when it left meanwhile. */
async function noteText(file: string, maxBytes: number): Promise<string | null | typeof GONE> {
    try {
        const { size } = await stat(file);

        return size > maxBytes ? null : await readFile(file, 'utf8');
    } catch (error) {
        if (isMissing(error)) {
            return GONE;
        }

        throw error;
    }
}

/** Where a file stands in the workspace, for the resource a hit names: its path never travels. */
type Place = { path: string; source: CollectionSearchHit['source'] };

function resourcePlace(base: string, file: string): Place | null {
    const path = relative(base, file).split(sep).join('/');

    if (path.startsWith('docs/') && path.endsWith('.md')) {
        // A doc is told by its file name, whichever folder holds it.
        return { path: path.slice(path.lastIndexOf('/') + 1), source: 'doc' };
    }

    if (!path.startsWith('collections/')) {
        return null;
    }

    const place = collectionFilePlace(path.slice(12));

    return place === null ? null : { path: place.path, source: place.kind };
}
