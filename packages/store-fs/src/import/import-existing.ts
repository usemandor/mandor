import {
    environmentFingerprint,
    fingerprintOf,
    claimOfHeld,
    modelFingerprint,
    placesInScope,
    responseFingerprint,
    type ExistingResource,
    type ResourcePlace,
    workspaceFingerprint,
} from '@mandor/interop-core';
import { type Connection, docsInTree, type Environment } from '@mandor/schema';

import { listConnections } from '../connection/list-connections.js';
import { MAX_FILE_BYTES } from '../disk/read-file-text.js';
import { readDocAt } from '../doc/read-doc.js';
import { readDocTree } from '../doc/read-doc-tree.js';
import { listEnvironments } from '../environment/list-environments.js';
import { readModelContents } from '../named-model/read-model.js';
import { readResponseContents } from '../named-response/read-response.js';
import { listGrpcDefinitions } from '../grpc-definition/list-grpc-definitions.js';
import { readGrpcDefinition } from '../grpc-definition/read-grpc-definition.js';
import { listSavedGraphqlSchemas } from '../saved-graphql-schema/list-saved-graphql-schemas.js';
import { readSavedGraphqlSchema } from '../saved-graphql-schema/read-saved-graphql-schema.js';
import { readWorkspace } from '../workspace/read-workspace.js';
import { existingNodesOf } from './existing-nodes.js';

/** What is read of a workspace: the places a plan compares, and of which collections. */
export type ExistingAsk = {
    /** All of them without it. */
    places?: ReadonlySet<ResourcePlace> | undefined;
    /** All of them without it. */
    collections?: readonly string[] | undefined;
};

type Reader = (root: string, workspaceId: string) => Promise<ExistingResource[]>;

/** How what stands beside the collections is read, in the order it is told. */
const BESIDE: readonly (readonly [ResourcePlace, Reader])[] = [
    ['workspace', workspaceOf],
    ['environment', environmentsOf],
    ['connection', connectionsOf],
    ['doc', docsOf],
    ['graphql-schema', graphqlSchemasOf],
    ['grpc-definition', grpcDefinitionsOf],
    ['model', existingModelsOf],
    ['response', existingResponsesOf],
];

/**
 * What the workspace already holds, as the plan sees it: every connection, environment, model,
 * shared response and GraphQL schema with its origin, every folder and every note with none, every item with whatever import wrote it,
 * and the auth of the workspace file when there is one. This is the side of the diff the user's own work lives
 * on, so it is read straight from disk and never guessed.
 */
export async function existingResourcesOf(
    root: string,
    workspaceId: string,
    { places = placesInScope('workspace'), collections }: ExistingAsk = {},
): Promise<ExistingResource[]> {
    const beside = BESIDE.filter(([place]) => places.has(place)).map(([, read]) =>
        read(root, workspaceId),
    );
    const nodes = places.has('collection') ? [existingNodesOf(root, workspaceId, collections)] : [];

    return (await Promise.all([...beside, ...nodes])).flat();
}

/**
 * The workspace file counts as a resource only while it holds something an import could have
 * written: its auth, or the claim over it. Variables alone do not make it one:
 * the import merges them, and from then on they are the person's.
 */
async function workspaceOf(root: string, workspaceId: string): Promise<ExistingResource[]> {
    const read = await readWorkspace(root, workspaceId);

    if (!read.ok || (read.value.importOrigin === undefined && read.value.auth === undefined)) {
        return [];
    }

    return [
        {
            place: 'workspace',
            route: '.',
            name: read.value.name,
            origin: read.value.importOrigin,
            fingerprint: workspaceFingerprint(read.value),
        },
    ];
}

async function environmentsOf(root: string, workspaceId: string): Promise<ExistingResource[]> {
    return (await listEnvironments(root, workspaceId)).environments.map(environmentOf);
}

/** Names only: the values of an environment belong to the person who filled them in. */
function environmentOf(environment: Environment): ExistingResource {
    return {
        place: 'environment',
        route: environment.id,
        name: environment.name,
        origin: environment.origin,
        fingerprint: environmentFingerprint(environment),
        fields: environment,
    };
}

async function connectionsOf(root: string, workspaceId: string): Promise<ExistingResource[]> {
    return (await listConnections(root, workspaceId)).connections.map(connectionOf);
}

function connectionOf(connection: Connection): ExistingResource {
    return {
        place: 'connection',
        route: connection.id,
        name: connection.name,
        origin: connection.origin,
        fingerprint: claimOfHeld('connection', connection.name, connection),
        fields: connection,
    };
}

/** Every model, with the schema an arriving one is told apart by. */
export async function existingModelsOf(
    root: string,
    workspaceId: string,
): Promise<ExistingResource[]> {
    const contents = await readModelContents(root, workspaceId);

    return [...contents].map(([name, content]) => ({
        place: 'model',
        route: name,
        name,
        origin: content.origin,
        fingerprint: modelFingerprint(content),
        fields: content,
    }));
}

/** Every shared response, with what an arriving one is told apart by. */
export async function existingResponsesOf(
    root: string,
    workspaceId: string,
): Promise<ExistingResource[]> {
    const contents = await readResponseContents(root, workspaceId);

    return [...contents].map(([name, content]) => ({
        place: 'response',
        route: name,
        name,
        origin: content.origin,
        fingerprint: responseFingerprint(content),
        fields: content,
    }));
}

/** Every note, with the hash of what it says: one already there word for word is not brought. */
async function docsOf(root: string, workspaceId: string): Promise<ExistingResource[]> {
    const docs = docsInTree(await readDocTree(root, workspaceId));

    return Promise.all(
        docs.map(async ({ name, title, path }) => ({
            place: 'doc' as const,
            route: name,
            name: title,
            fingerprint: await textFingerprint(root, workspaceId, path),
        })),
    );
}

async function textFingerprint(
    root: string,
    workspaceId: string,
    path: string,
): Promise<string | undefined> {
    try {
        return fingerprintOf({ text: await readDocAt(root, workspaceId, path) });
    } catch {
        return undefined;
    }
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

/** Every gRPC definition with the import that wrote it, read only for one an import wrote. */
async function grpcDefinitionsOf(root: string, workspaceId: string): Promise<ExistingResource[]> {
    const { definitions } = await listGrpcDefinitions(root, workspaceId);

    return Promise.all(
        definitions.map(async ({ id, name, origin }) => ({
            place: 'grpc-definition' as const,
            route: id,
            name,
            origin,
            fingerprint:
                origin === undefined
                    ? undefined
                    : await definitionFingerprint(root, workspaceId, id),
        })),
    );
}

async function definitionFingerprint(
    root: string,
    workspaceId: string,
    id: string,
): Promise<string | undefined> {
    try {
        const { name, files } = await readGrpcDefinition(root, workspaceId, id);

        return fingerprintOf({ name, files });
    } catch {
        return undefined;
    }
}
