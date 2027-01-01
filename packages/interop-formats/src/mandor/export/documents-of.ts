import {
    type FormatFile,
    type WorkspaceData,
    type WorkspaceFolderNode,
    type WorkspaceModel,
    type WorkspaceResponse,
    wholeFile,
    withoutFiles,
} from '@mandor/interop-core';
import {
    BUNDLE_FORMAT,
    ownScriptsOrNothing,
    withResponseRefs,
    type CollectionItem,
    type Connection,
    type Environment,
    type GrpcDefinition,
    type SavedGraphqlSchema,
    type Variable,
    type WorkspaceKind,
} from '@mandor/schema';

type Document = FormatFile['document'];

const EXTENSION = '.mandor.yaml';

/** The record without the keys that say nothing: an absent value and an empty list are no decision. */
function present(entries: Record<string, unknown>): Document {
    return Object.fromEntries(
        Object.entries(entries).filter(
            ([, value]) => value !== undefined && !(Array.isArray(value) && value.length === 0),
        ),
    );
}

/** A secret leaves empty and marked: the value belongs to whoever filled it in, never to a file. */
function variableOf(variable: Variable): Variable {
    return {
        name: variable.name,
        value: variable.secret ? '' : variable.value,
        enabled: variable.enabled,
        secret: variable.secret,
    };
}

function environmentOf(environment: Environment): Document {
    return {
        id: environment.id,
        name: environment.name,
        variables: environment.variables.map(variableOf),
    };
}

/** The file's own claim over a connection is not the connection's: the import will make its own. */
function connectionOf(connection: Connection): Document {
    return Object.fromEntries(Object.entries(connection).filter(([key]) => key !== 'origin'));
}

/** The SDL leaves whole; the import that wrote the schema stays behind, like a connection's. */
function graphqlSchemaOf(schema: SavedGraphqlSchema): Document {
    return { id: schema.id, name: schema.name, sdl: schema.sdl };
}

/** The `.proto` texts leave whole; the import that wrote the definition stays behind. */
function grpcDefinitionOf({ id, name, files }: GrpcDefinition): Document {
    return { id, name, files };
}

function itemOf(item: CollectionItem): Document {
    // A shared response leaves once, beside the models: the request says its name.
    const body = withoutFiles(withResponseRefs(item).body);

    return { kind: item.kind, name: item.name, ...present({ tags: item.tags }), body };
}

/** A model leaves as it is written, comments and all, and says its folders only when it has any. */
function modelOf({ name, description, schema, folder }: WorkspaceModel): Document {
    return { name, ...present({ description }), schema, ...present({ folder }) };
}

/** A shared response leaves as a model does: the import that wrote it stays behind. */
function responseOf(response: WorkspaceResponse): Document {
    const { name, folder, ...content } = response;

    delete content.origin;

    return { name, ...content, ...present({ folder }) };
}

/** A collection or a folder: what it declares of itself, then what hangs from it. */
function levelOf(level: WorkspaceFolderNode): Document {
    const { description, variables, auth, headers, scripts } = level.settings;

    return {
        name: level.name,
        ...present({
            description,
            variables,
            auth,
            headers,
            scripts: ownScriptsOrNothing(scripts),
            folders: level.folders.map(levelOf),
            items: level.items.map(itemOf),
            sequence: level.sequence,
        }),
    };
}

function bundleOf(data: WorkspaceData, app: WorkspaceKind): Document {
    return {
        mandor: 'workspace',
        formatVersion: BUNDLE_FORMAT,
        app,
        workspace: {
            name: data.name,
            ...present({ auth: data.auth }),
        },
        environments: data.environments.map(environmentOf),
        collections: data.collections.map(levelOf),
        docs: data.docs.map(({ name, title, text, folder }) => ({
            name,
            title,
            text,
            ...present({ folder }),
        })),
        // Only Realtime has connections: a workspace without any writes no key for them, nor for
        // GraphQL schemas when it keeps none.
        ...present({
            models: data.models?.map(modelOf),
            responses: data.responses?.map(responseOf),
            connections: data.connections.map(connectionOf),
            globals: data.globals.map(variableOf),
            graphqlSchemas: data.graphqlSchemas?.map(graphqlSchemaOf),
            grpcDefinitions: data.grpcDefinitions?.map(grpcDefinitionOf),
        }),
    };
}

/** The workspace as the one bundle it is, in a file named after it. */
export function documentsOf(data: WorkspaceData, app: WorkspaceKind): FormatFile[] {
    return wholeFile(data, EXTENSION, bundleOf(data, app));
}
