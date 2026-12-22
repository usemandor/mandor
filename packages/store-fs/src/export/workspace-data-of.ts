import type {
    AuthConfig,
    CollectionItem,
    CollectionNode,
    ConcreteAuth,
    FolderSettings,
    SavedGraphqlSchema,
} from '@mandor/schema';
import type {
    WorkspaceCollectionSource,
    WorkspaceData,
    WorkspaceDoc,
    WorkspaceFolderNode,
    WorkspaceFolderSettings,
} from '@mandor/interop-core';

import { readCollectionTree } from '../collection/read-collection-tree.js';
import { readFolderSettings } from '../collection/read-folder-settings.js';
import { readItem } from '../collection/read-item.js';
import { listConnections } from '../connection/list-connections.js';
import { docParts } from '../doc/doc-parts.js';
import { listDocs } from '../doc/list-docs.js';
import { readDoc } from '../doc/read-doc.js';
import { listEnvironments } from '../environment/list-environments.js';
import { readGlobals } from '../globals/read-globals.js';
import { listSavedGraphqlSchemas } from '../saved-graphql-schema/list-saved-graphql-schemas.js';
import { readSavedGraphqlSchema } from '../saved-graphql-schema/read-saved-graphql-schema.js';
import { readWorkspace } from '../workspace/read-workspace.js';

/** The item a `keep` question is about: where it sits in the tree and the tags it carries. */
export type KeptItem = { path: string; tags: readonly string[] };

/**
 * What the read is asked for. `schemaBytes` is the most a GraphQL schema may weigh: the package
 * does not know it, so whoever reads says it. `collection` reads only that top-level collection.
 * `keep` is asked once per item; an item that answers `false` does not come out, and a level
 * left with nothing in it does not either.
 */
export type WorkspaceDataAsk = {
    schemaBytes: number;
    collection?: string | undefined;
    keep?: ((item: KeptItem) => boolean) | undefined;
};

/** The disk the walk reads from, and the question that decides which items come out. */
type Walk = {
    root: string;
    workspaceId: string;
    keep: ((item: KeptItem) => boolean) | undefined;
};

/**
 * The workspace as the codec wants it, read straight off the disk this process owns: the
 * connections, the environments, the auth and variables of the workspace file, its docs, its
 * GraphQL schemas, and the tree of each collection, every level with what it declares. Nothing here is guessed from a tree
 * that never opened a body.
 * With a `collection` route only that collection is read; the rest of the tree is left alone.
 */
export async function workspaceDataOf(
    root: string,
    workspaceId: string,
    { schemaBytes, collection, keep }: WorkspaceDataAsk,
): Promise<WorkspaceData> {
    const [workspace, listed, environments, tree, docs, graphqlSchemas] = await Promise.all([
        readWorkspace(root, workspaceId),
        listConnections(root, workspaceId),
        listEnvironments(root, workspaceId),
        readCollectionTree(root, workspaceId),
        docsOf(root, workspaceId),
        graphqlSchemasOf(root, workspaceId, schemaBytes),
    ]);

    const collections = await collectionsOf(
        { root, workspaceId, keep },
        nodesOf(tree.nodes, collection),
    );

    return {
        name: workspace.ok ? workspace.value.name : workspaceId,
        connections: listed.connections,
        environments: environments.environments,
        auth: concreteOf(workspace.ok ? workspace.value.auth : undefined),
        // The globals of the origin, secrets empty on disk: each format carries them at its level.
        globals: (await readGlobals(root).catch(() => ({ variables: [] }))).variables,
        docs,
        collections,
        graphqlSchemas,
    };
}

/** The top level of the tree, or only the collection the route names. */
function nodesOf(
    nodes: readonly CollectionNode[],
    collection: string | undefined,
): readonly CollectionNode[] {
    return collection === undefined ? nodes : nodes.filter((node) => node.path === collection);
}

/** Every doc with the text it has on disk and the title it is known by: a note leaves as it is. */
async function docsOf(root: string, workspaceId: string): Promise<WorkspaceDoc[]> {
    const listed = await listDocs(root, workspaceId);

    return Promise.all(
        listed.map(async ({ name, title }) => {
            const text = await readDoc(root, workspaceId, name);

            return { name, title, text, body: docParts(text).body };
        }),
    );
}

/** Every GraphQL schema the workspace keeps, its SDL whole: a schema leaves as it arrived. */
async function graphqlSchemasOf(
    root: string,
    workspaceId: string,
    schemaBytes: number,
): Promise<SavedGraphqlSchema[]> {
    const { schemas } = await listSavedGraphqlSchemas(root, workspaceId);

    return Promise.all(
        schemas.map(({ id }) => readSavedGraphqlSchema(root, workspaceId, id, schemaBytes)),
    );
}

/** The top level of a tree is collections and nothing else: the reader builds no other node there. */
function isCollection(node: CollectionNode): node is CollectionNode & { kind: 'collection' } {
    return node.kind === 'collection';
}

async function collectionsOf(
    walk: Walk,
    nodes: readonly CollectionNode[],
): Promise<WorkspaceCollectionSource[]> {
    const collections: WorkspaceCollectionSource[] = [];

    for (const node of nodes.filter(isCollection)) {
        const level = await levelOf(walk, node);

        if (level !== null) {
            collections.push(level);
        }
    }

    return collections;
}

/**
 * One collection or folder with what its file declares, the folders inside it and its items.
 * When `keep` is asked, a level with no item or folder left is `null`: it does not come out.
 */
async function levelOf(
    walk: Walk,
    level: CollectionNode & { kind: 'collection' | 'folder' },
): Promise<WorkspaceFolderNode | null> {
    const file = await readFolderSettings(walk.root, walk.workspaceId, level.path);
    const folders: WorkspaceFolderNode[] = [];
    const items: CollectionItem[] = [];
    const places: ('folder' | 'item')[] = [];

    for (const node of level.children) {
        const child = await childOf(walk, node);

        if (child === null) {
            continue;
        }

        places.push(child.place);

        if (child.place === 'folder') {
            folders.push(child.folder);
        } else {
            items.push(child.item);
        }
    }

    if (walk.keep !== undefined && places.length === 0) {
        return null;
    }

    return { name: level.name, settings: settingsOf(file), folders, items, ...arrangedOf(places) };
}

/** What a node of a level comes out as, and the place it takes in it. */
type Child =
    { place: 'folder'; folder: WorkspaceFolderNode } | { place: 'item'; item: CollectionItem };

/** The folder or item a node comes out as, or `null` when `keep` is asked and it does not. */
async function childOf(walk: Walk, node: CollectionNode): Promise<Child | null> {
    if (node.kind === 'folder') {
        const folder = await levelOf(walk, node);

        return folder === null ? null : { place: 'folder', folder };
    }

    const item = await readItem(walk.root, walk.workspaceId, node.path);

    return walk.keep === undefined || walk.keep({ path: node.path, tags: item.tags })
        ? { place: 'item', item }
        : null;
}

/** The arrangement of a level, said only when a folder comes after an item. */
function arrangedOf(places: readonly ('folder' | 'item')[]): { sequence?: ('folder' | 'item')[] } {
    const firstItem = places.indexOf('item');

    return firstItem !== -1 && firstItem < places.lastIndexOf('folder')
        ? { sequence: [...places] }
        : {};
}

function settingsOf(file: FolderSettings): WorkspaceFolderSettings {
    return {
        ...(file.description === undefined ? {} : { description: file.description }),
        variables: file.variables ?? [],
        auth: concreteOf(file.auth),
        headers: file.headers ?? [],
        ...(file.scripts === undefined ? {} : { scripts: file.scripts }),
    };
}

/** An auth that decides at this level; absent and `{ inherit: true }` both defer. */
function concreteOf(auth: AuthConfig | undefined): ConcreteAuth | undefined {
    return auth === undefined || 'inherit' in auth ? undefined : auth;
}
