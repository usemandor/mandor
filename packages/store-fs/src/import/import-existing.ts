import {
    chooseByKey,
    connectionClaimFingerprint,
    connectionWrittenFingerprint,
    environmentFingerprint,
    fingerprintOf,
    type ExistingResource,
    type KeyHandlers,
    workspaceFingerprint,
} from '@mandor/interop-core';
import type { CollectionNode, Connection, Environment, Workspace } from '@mandor/schema';

import { MAX_FILE_BYTES } from '../disk/read-file-text.js';

import { readCollectionsOf, readCollectionTree } from '../collection/read-collection-tree.js';
import { readFolderFile, readFolderSettings } from '../collection/read-folder-settings.js';
import { readItem } from '../collection/read-item.js';
import { listConnections } from '../connection/list-connections.js';
import { listDocs } from '../doc/list-docs.js';
import { readDoc } from '../doc/read-doc.js';
import { listEnvironments } from '../environment/list-environments.js';
import { listSavedGraphqlSchemas } from '../saved-graphql-schema/list-saved-graphql-schemas.js';
import { readSavedGraphqlSchema } from '../saved-graphql-schema/read-saved-graphql-schema.js';
import { readWorkspace } from '../workspace/read-workspace.js';
import { ownFingerprint } from './own-collection.js';

/**
 * What the workspace already holds, as the plan sees it: every connection, environment and GraphQL
 * schema with its origin, every folder and every note with none, every item with whatever import wrote it,
 * and the auth of the workspace file when there is one. This is the side of the diff the user's own work lives
 * on, so it is read straight from disk and never guessed. With `collections` named, only those
 * are read; all of them without.
 */
export async function existingResourcesOf(
    root: string,
    workspaceId: string,
    collections?: readonly string[],
): Promise<ExistingResource[]> {
    const [listed, nodes, environments, workspace, docs, schemas] = await Promise.all([
        listConnections(root, workspaceId),
        collectionsOf(root, workspaceId, collections),
        listEnvironments(root, workspaceId),
        readWorkspace(root, workspaceId),
        docsOf(root, workspaceId),
        graphqlSchemasOf(root, workspaceId),
    ]);

    return [
        ...(workspace.ok ? workspaceOf(workspace.value) : []),
        ...environments.environments.map(environmentOf),
        ...listed.connections.map(connectionOf),
        ...docs,
        ...schemas,
        ...(await nodesOf(root, workspaceId, nodes)),
    ];
}

async function collectionsOf(
    root: string,
    workspaceId: string,
    routes: readonly string[] | undefined,
): Promise<CollectionNode[]> {
    return routes === undefined
        ? (await readCollectionTree(root, workspaceId)).nodes
        : (await readCollectionsOf(root, workspaceId, (name) => routes.includes(name))).nodes;
}

/** Every note, with the hash of what it says: one already there word for word is not brought. */
async function docsOf(root: string, workspaceId: string): Promise<ExistingResource[]> {
    const docs = await listDocs(root, workspaceId);

    return Promise.all(
        docs.map(async ({ name, title }) => ({
            place: 'doc' as const,
            route: name,
            name: title,
            fingerprint: await textFingerprint(root, workspaceId, name),
        })),
    );
}

async function textFingerprint(
    root: string,
    workspaceId: string,
    name: string,
): Promise<string | undefined> {
    try {
        return fingerprintOf({ text: await readDoc(root, workspaceId, name) });
    } catch {
        return undefined;
    }
}

/**
 * A connection as the plan sees it: what the mapper hashed when it wrote it (the name, the address,
 * the transport and the headers), and next to it everything an import writes into the file as one
 * hash, which is what tells an update that would write what is already there. The first is what
 * says a person edited it; the second is what says the rest of the file is the document's too.
 */
function connectionOf(connection: Connection): ExistingResource {
    return {
        place: 'connection',
        route: connection.id,
        name: connection.name,
        origin: connection.origin,
        fingerprint: connectionClaimFingerprint(connection),
        written: connectionWrittenFingerprint(connection.name, connection),
    };
}

async function nodesOf(
    root: string,
    workspaceId: string,
    nodes: readonly CollectionNode[],
): Promise<ExistingResource[]> {
    const found: ExistingResource[] = [];
    const readers = readersOf(root, workspaceId);

    for (const node of nodes) {
        found.push(...(await chooseByKey(readers, node.kind, node)));
    }

    return found;
}

/** How each kind of node reads: itself first, then what hangs from it. */
function readersOf(
    root: string,
    workspaceId: string,
): KeyHandlers<'kind', CollectionNode, Promise<ExistingResource[]>> {
    return {
        collection: async (node) => {
            const file = await readFolderSettings(root, workspaceId, node.path);

            return [
                {
                    place: 'collection',
                    route: node.path,
                    name: node.name,
                    origin: file.importOrigin,
                    fingerprint: ownFingerprint(file),
                },
                ...(await nodesOf(root, workspaceId, node.children)),
            ];
        },
        folder: async (node) => [
            {
                place: 'folder',
                route: node.path,
                name: node.name,
                fingerprint: await folderFingerprintOf(root, workspaceId, node.path),
            },
            ...(await nodesOf(root, workspaceId, node.children)),
        ],
        item: async (node) => {
            const item = await readItem(root, workspaceId, node.path);

            return [
                {
                    place: 'item',
                    route: node.path,
                    name: node.name,
                    origin: item.origin,
                    itemKind: item.kind,
                    // What the mapper hashed when it wrote the item: the name, the tags it brought
                    // and the body, and nothing else of the envelope around them.
                    fingerprint: fingerprintOf({
                        name: item.name,
                        ...(item.tags.length === 0 ? {} : { tags: item.tags }),
                        ...item.body,
                    }),
                },
            ];
        },
    };
}

/**
 * The name and the settings the file of a folder holds, as one hash: what an update compares to
 * tell it would write what is already there. A folder without a file has nothing read, so the
 * update that would make its file is never told to change nothing.
 */
async function folderFingerprintOf(
    root: string,
    workspaceId: string,
    path: string,
): Promise<string | undefined> {
    const file = await readFolderFile(root, workspaceId, path);

    return file === undefined ? undefined : ownFingerprint(file);
}

/**
 * The workspace file counts as a resource only while it holds something an import could have
 * written: its auth, or the claim over it. Variables alone do not make it one:
 * the import merges them, and from then on they are the person's.
 */
function workspaceOf(workspace: Workspace): ExistingResource[] {
    if (workspace.importOrigin === undefined && workspace.auth === undefined) {
        return [];
    }

    return [
        {
            place: 'workspace',
            route: '.',
            name: workspace.name,
            origin: workspace.importOrigin,
            fingerprint: workspaceFingerprint(workspace),
        },
    ];
}

/** Names only: the values of an environment belong to the person who filled them in. */
function environmentOf(environment: Environment): ExistingResource {
    return {
        place: 'environment',
        route: environment.id,
        name: environment.name,
        origin: environment.origin,
        fingerprint: environmentFingerprint(environment),
    };
}

/**
 * Every GraphQL schema with the import that wrote it. The SDL is read only for one an import
 * wrote, to tell whether a person replaced it since; one that cannot be read is said to have
 * drifted, so an update over it starts out unmarked.
 */
async function graphqlSchemasOf(root: string, workspaceId: string): Promise<ExistingResource[]> {
    const { schemas } = await listSavedGraphqlSchemas(root, workspaceId);

    return Promise.all(
        schemas.map(async ({ id, name, origin }) => ({
            place: 'graphql-schema' as const,
            route: id,
            name,
            origin,
            fingerprint:
                origin === undefined ? undefined : await sdlFingerprint(root, workspaceId, id),
        })),
    );
}

async function sdlFingerprint(
    root: string,
    workspaceId: string,
    id: string,
): Promise<string | undefined> {
    try {
        const schema = await readSavedGraphqlSchema(root, workspaceId, id, MAX_FILE_BYTES);

        return fingerprintOf({ name: schema.name, sdl: schema.sdl });
    } catch {
        return undefined;
    }
}
