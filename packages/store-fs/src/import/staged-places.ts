import { relative } from 'node:path';

import type { ImportPlanEntry, ResourcePlace } from '@mandor/interop-core';
import { segmentsOf } from '@mandor/schema';

import { collectionsFile, folderDir } from '../collection/collection-path.js';
import { connectionFile } from '../connection/connection-path.js';
import { docsDir } from '../doc/doc-path.js';
import { environmentFile } from '../environment/environment-path.js';
import { grpcDefinitionFile } from '../grpc-definition/grpc-definition-path.js';
import { modelsSpace } from '../named-model/models-space.js';
import { globalsFile } from '../repo/repo-path.js';
import { savedGraphqlSchemaFiles } from '../saved-graphql-schema/saved-graphql-schema-path.js';
import { treeDir } from '../tree/tree-path.js';
import { workspaceFile } from '../workspace/workspace-path.js';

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
    // The whole tree of docs: a new one may bring folders and the order of each level.
    doc: (root, ws) => [docsDir(root, ws)],
    environment: (root, ws, route) => [environmentFile(root, ws, route)],
    folder: inCollection,
    globals: (root) => [globalsFile(root)],
    'graphql-schema': (root, ws, route) => Object.values(savedGraphqlSchemaFiles(root, ws, route)),
    'grpc-definition': (root, ws, route) => [grpcDefinitionFile(root, ws, route)],
    item: inCollection,
    // The whole tree of models, as with the docs; the shared responses are filed in it.
    model: (root, ws) => [treeDir(modelsSpace(root, ws))],
    response: (root, ws) => [treeDir(modelsSpace(root, ws))],
    workspace: (root, ws) => [workspaceFile(root, ws)],
};

/** The places applying these entries changes, as paths from the root. */
export function placesOf(
    root: string,
    workspaceId: string,
    entries: readonly ImportPlanEntry[],
): string[] {
    const paths = entries
        .filter(changes)
        .flatMap((entry) => WRITTEN[entry.place](root, workspaceId, entry.route));

    return [...new Set(paths.map((path) => relative(root, path)))];
}

/** Whether applying an entry writes or removes something. */
function changes(entry: ImportPlanEntry): boolean {
    return entry.selected && entry.class !== 'conflict' && entry.unchanged !== true;
}
