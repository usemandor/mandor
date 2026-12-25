import { relative } from 'node:path';

import type { ImportPlanEntry, ResourcePlace } from '@mandor/interop-core';
import { segmentsOf } from '@mandor/schema';

import { collectionsFile, folderDir } from '../collection/collection-path.js';
import { connectionFile } from '../connection/connection-path.js';
import { cookieJarFile } from '../cookies/cookie-jar-path.js';
import { docFile } from '../doc/doc-path.js';
import { environmentFile } from '../environment/environment-path.js';
import { globalsFile } from '../repo/repo-path.js';
import { savedGraphqlSchemaFiles } from '../saved-graphql-schema/saved-graphql-schema-path.js';
import { workspaceFile } from '../workspace/workspace-path.js';

/** Paths from the root: the ones worked on in the stage, and the ones that only go. */
export type StagedPlaces = { copied: string[]; dropped: string[] };

type PathsOf = (root: string, workspaceId: string, route: string) => string[];

/** A collection lands whole, so anything under it is that one folder. */
function collectionFolder(root: string, workspaceId: string, route: string): string {
    return folderDir(root, workspaceId, segmentsOf(route).slice(0, 1).join('/'));
}

function inCollection(root: string, workspaceId: string, route: string): string[] {
    return [collectionFolder(root, workspaceId, route)];
}

const WRITTEN: Record<ResourcePlace, PathsOf> = {
    collection: (root, ws, route) => [collectionsFile(root, ws), collectionFolder(root, ws, route)],
    connection: (root, ws, route) => [connectionFile(root, ws, route)],
    doc: (root, ws, route) => [docFile(root, ws, route)],
    environment: (root, ws, route) => [environmentFile(root, ws, route)],
    folder: inCollection,
    globals: (root) => [globalsFile(root)],
    'graphql-schema': (root, ws, route) => Object.values(savedGraphqlSchemaFiles(root, ws, route)),
    item: inCollection,
    workspace: (root, ws) => [workspaceFile(root, ws)],
};

/** What leaves with a removal besides its own file. It is moved aside, never copied: it holds values. */
const DROPPED_WITH: Partial<Record<ResourcePlace, PathsOf>> = {
    environment: (root, ws, route) => [cookieJarFile(root, ws, route)],
};

/** The places applying these entries changes. */
export function placesOf(
    root: string,
    workspaceId: string,
    entries: readonly ImportPlanEntry[],
): StagedPlaces {
    const changing = entries.filter(changes);
    const copied = changing.flatMap((entry) =>
        WRITTEN[entry.place](root, workspaceId, entry.route),
    );
    const dropped = changing
        .filter((entry) => entry.class === 'removal')
        .flatMap((entry) => DROPPED_WITH[entry.place]?.(root, workspaceId, entry.route) ?? []);

    return { copied: fromRoot(root, copied), dropped: fromRoot(root, dropped) };
}

/** Whether applying an entry writes or removes something. */
export function changes(entry: ImportPlanEntry): boolean {
    return entry.selected && entry.class !== 'conflict' && entry.unchanged !== true;
}

function fromRoot(root: string, paths: readonly string[]): string[] {
    return [...new Set(paths.map((path) => relative(root, path)))];
}
