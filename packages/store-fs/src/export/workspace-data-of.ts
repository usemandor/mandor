import {
    asExample,
    docsInTree,
    withSharedResponses,
    type AuthConfig,
    type CollectionItem,
    type ConcreteAuth,
    type FolderSettings,
    type ResponseContent,
    type GrpcDefinition,
    type SavedGraphqlSchema,
} from '@mandor/schema';
import type {
    WorkspaceData,
    WorkspaceDoc,
    WorkspaceFolderNode,
    WorkspaceFolderSettings,
    WorkspaceResponse,
} from '@mandor/interop-core';

import {
    walkCollections,
    type WalkedLevel,
    type WalkMakers,
} from '../collection/walk-collections.js';
import { listConnections } from '../connection/list-connections.js';
import { docParts } from '../doc/doc-parts.js';
import { readDocAt } from '../doc/read-doc.js';
import { readDocTree } from '../doc/read-doc-tree.js';
import { listEnvironments } from '../environment/list-environments.js';
import { readGlobals } from '../globals/read-globals.js';
import { listGrpcDefinitions } from '../grpc-definition/list-grpc-definitions.js';
import { readGrpcDefinition } from '../grpc-definition/read-grpc-definition.js';
import { listSavedGraphqlSchemas } from '../saved-graphql-schema/list-saved-graphql-schemas.js';
import { readSavedGraphqlSchema } from '../saved-graphql-schema/read-saved-graphql-schema.js';
import { readWorkspace } from '../workspace/read-workspace.js';
import { modelsOfWorkspace } from './models-of-workspace.js';
import { responsesOfWorkspace } from './responses-of-workspace.js';

/** The item a `keep` question is about: where it sits in the tree and the tags it carries. */
export type KeptItem = { path: string; tags: readonly string[] };

/**
 * What the read is asked for. `schemaBytes` is the most a GraphQL schema may weigh: the package
 * does not know it, so whoever reads says it. `collection` reads only that top-level collection.
 * `keep` is asked once per item; an item that answers `false` does not come out, and a level
 * left with nothing in it does not either, unless `keepEmpty` takes it by its route.
 */
export type WorkspaceDataAsk = {
    schemaBytes: number;
    collection?: string | undefined;
    keep?: ((item: KeptItem) => boolean) | undefined;
    keepEmpty?: ((path: string) => boolean) | undefined;
};

/**
 * The workspace as the codec wants it, read straight off the disk this process owns: the
 * connections, the environments, the auth and variables of the workspace file, its docs, its
 * models and shared responses, its GraphQL schemas and gRPC definitions, and the tree of each collection, every level
 * with what it declares and every request with the shared responses it calls answered. With a
 * `collection` route only that collection is read; the rest of the tree is left alone.
 */
export async function workspaceDataOf(
    root: string,
    workspaceId: string,
    { schemaBytes, collection, keep, keepEmpty }: WorkspaceDataAsk,
): Promise<WorkspaceData> {
    const [responses, grpcDefinitions] = await Promise.all([
        responsesOfWorkspace(root, workspaceId),
        grpcDefinitionsOf(root, workspaceId),
    ]);
    const [workspace, listed, environments, collections, docs, graphqlSchemas, models] =
        await Promise.all([
            readWorkspace(root, workspaceId),
            listConnections(root, workspaceId),
            listEnvironments(root, workspaceId),
            walkCollections(
                root,
                workspaceId,
                makersOf({ keep, keepEmpty }, answersOf(responses)),
                (name) => collection === undefined || name === collection,
            ),
            docsOf(root, workspaceId),
            graphqlSchemasOf(root, workspaceId, schemaBytes),
            modelsOfWorkspace(root, workspaceId),
        ]);

    return {
        name: workspace.ok ? workspace.value.name : workspaceId,
        connections: listed.connections,
        environments: environments.environments,
        defaultEnvironment: workspace.ok ? workspace.value.defaultEnvironment : undefined,
        auth: concreteOf(workspace.ok ? workspace.value.auth : undefined),
        // The globals of the origin, secrets empty on disk: each format carries them at its level.
        globals: (await readGlobals(root).catch(() => ({ variables: [] }))).variables,
        docs,
        collections: foldersOf(collections.made),
        graphqlSchemas,
        ...(grpcDefinitions.length > 0 && { grpcDefinitions }),
        ...(models.length > 0 && { models }),
        ...(responses.length > 0 && { responses }),
    };
}

/** What each shared response answers, by its name. */
function answersOf(responses: readonly WorkspaceResponse[]): ReadonlyMap<string, ResponseContent> {
    return new Map(
        responses.map((response) => {
            const content = { ...response };

            delete content.folder;

            return [content.name, content];
        }),
    );
}

/**
 * The item with each call answered; one that calls a response nobody has keeps the shape of an
 * example, so whoever reads the examples as data reads the others all the same.
 */
function answered(item: CollectionItem, answers: ReadonlyMap<string, ResponseContent>) {
    const shared = withSharedResponses(item, answers);
    const examples: unknown = shared.body['examples'];

    return Array.isArray(examples)
        ? { ...shared, body: { ...shared.body, examples: examples.map(asExample) } }
        : shared;
}

/**
 * Every doc in reading order, with the text it has on disk, the title it is known by and the
 * folders it is in: a note leaves as it is.
 */
async function docsOf(root: string, workspaceId: string): Promise<WorkspaceDoc[]> {
    const listed = docsInTree(await readDocTree(root, workspaceId));

    return Promise.all(
        listed.map(async ({ name, title, folder, path }) => {
            const text = await readDocAt(root, workspaceId, path);
            const filed = folder.length === 0 ? {} : { folder };

            return { name, title, text, body: docParts(text).body, ...filed };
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

/** Every gRPC definition the workspace keeps, the texts of its `.proto` files whole. */
async function grpcDefinitionsOf(root: string, workspaceId: string): Promise<GrpcDefinition[]> {
    const { definitions } = await listGrpcDefinitions(root, workspaceId);

    return Promise.all(definitions.map(({ id }) => readGrpcDefinition(root, workspaceId, id)));
}

/** What a level holds once read, and the place it takes in it. */
type Child =
    { place: 'folder'; folder: WorkspaceFolderNode } | { place: 'item'; item: CollectionItem };

/** A collection is a level like any other: the walk gives it nothing above. */
function foldersOf(children: readonly Child[]): WorkspaceFolderNode[] {
    return children.flatMap((child) => ('folder' in child ? [child.folder] : []));
}

/**
 * What comes out of each thing the walk meets. When `keep` is asked, an item it refuses does not
 * come out, and neither does a level with nothing left in it that `keepEmpty` does not take.
 */
function makersOf(
    { keep, keepEmpty }: Pick<WorkspaceDataAsk, 'keep' | 'keepEmpty'>,
    answers: ReadonlyMap<string, ResponseContent>,
): WalkMakers<Child> {
    return {
        item: (path, item) =>
            keep === undefined || keep({ path, tags: item.tags })
                ? { place: 'item', item: answered(item, answers) }
                : null,
        level: (level, held) =>
            keep !== undefined && held.length === 0 && keepEmpty?.(level.path) !== true
                ? null
                : { place: 'folder', folder: folderNode(level, held) },
    };
}

/** One collection or folder with what its file declares, the folders inside it and its items. */
function folderNode({ settings }: WalkedLevel, held: readonly Child[]): WorkspaceFolderNode {
    return {
        name: settings.name,
        settings: settingsOf(settings),
        folders: foldersOf(held),
        items: held.flatMap((child) => ('item' in child ? [child.item] : [])),
        ...arrangedOf(held.map(({ place }) => place)),
    };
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
