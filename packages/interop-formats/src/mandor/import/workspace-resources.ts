import {
    connectionClaimFingerprint,
    degradation,
    environmentFingerprint,
    fingerprintOf,
    type ImportResource,
    workspaceFingerprint,
} from '@mandor/interop-core';
import {
    docTitle,
    spreadIntoEnvironments,
    type Connection,
    type Environment,
    type SavedGraphqlSchema,
    type Variable,
    type WorkspaceBundle,
} from '@mandor/schema';

import { mandorOrigin } from './mandor-origin.js';

/** A bundle never brings a secret in: whatever a hand-edited file puts in one enters empty. */
function variableOf(variable: Variable): Variable {
    return { ...variable, value: variable.secret ? '' : variable.value };
}

function settingsOf(bundle: WorkspaceBundle, sourceId: string): ImportResource[] {
    const { auth, name } = bundle.workspace;
    const fields: Record<string, unknown> = auth === undefined ? {} : { auth };

    if (Object.keys(fields).length === 0) {
        return [];
    }

    return [
        {
            place: 'workspace',
            itemKind: null,
            route: '.',
            name,
            fields,
            origin: mandorOrigin(sourceId, workspaceFingerprint({ auth })),
            degradations: [],
        },
    ];
}

function environmentOf(environment: Environment, sourceId: string): ImportResource {
    const variables = environment.variables.map(variableOf);

    return {
        place: 'environment',
        itemKind: null,
        route: environment.id,
        name: environment.name,
        fields: { name: environment.name, variables },
        origin: mandorOrigin(
            sourceId,
            environmentFingerprint({ name: environment.name, variables }),
        ),
        degradations: variables
            .filter((variable) => variable.secret)
            .map((variable) =>
                degradation('secretEntersEmptyEnvironment', { name: variable.name }),
            ),
    };
}

function connectionOf(connection: Connection, sourceId: string): ImportResource {
    return {
        place: 'connection',
        itemKind: null,
        route: connection.id,
        name: connection.name,
        // The origin of a file is not the connection's own: this import is the one that claims it.
        fields: Object.fromEntries(Object.entries(connection).filter(([key]) => key !== 'origin')),
        origin: mandorOrigin(sourceId, connectionClaimFingerprint(connection.name, connection)),
        degradations: [],
    };
}

function docOf(doc: WorkspaceBundle['docs'][number], sourceId: string): ImportResource {
    return {
        place: 'doc',
        itemKind: null,
        route: doc.name,
        name: doc.title ?? docTitle(doc.name),
        fields: { text: doc.text, ...(doc.folder === undefined ? {} : { folder: doc.folder }) },
        // Where a doc is filed is not what it says: moving it does not make it another.
        origin: mandorOrigin(sourceId, fingerprintOf({ text: doc.text })),
        degradations: [],
    };
}

/** A model is told by its name; where it is filed is not what it says. */
function modelOf(model: WorkspaceBundle['models'][number], sourceId: string): ImportResource {
    const { name, description, schema, folder } = model;
    const said = { schema, ...(description !== undefined && { description }) };

    return {
        place: 'model',
        itemKind: null,
        route: name,
        name,
        fields: { ...said, ...(folder !== undefined && { folder }) },
        origin: mandorOrigin(sourceId, fingerprintOf(said)),
        degradations: [],
    };
}

/** A schema keeps the id it had: the plan moves it off one a stranger holds in the workspace. */
function graphqlSchemaOf(schema: SavedGraphqlSchema, sourceId: string): ImportResource {
    const fields = { name: schema.name, sdl: schema.sdl };

    return {
        place: 'graphql-schema',
        itemKind: null,
        route: schema.id,
        name: schema.name,
        fields,
        origin: mandorOrigin(sourceId, fingerprintOf(fields)),
        degradations: [],
    };
}

/**
 * The environments of the bundle, with the variables an older bundle kept on its workspace spread
 * into them the way a migrated origin has them: each environment gets the names it lacked, and
 * `Base` is born with them all. The level they sat on no longer exists.
 */
function environmentsOf(bundle: WorkspaceBundle): Environment[] {
    const variables = bundle.workspace.variables;

    if (variables.length === 0) {
        return bundle.environments;
    }

    const taken = new Set(bundle.environments.map((environment) => environment.id));
    const base = { id: taken.has(BASE_ID) ? `${BASE_ID}-workspace` : BASE_ID, name: BASE_NAME };
    const spread = spreadIntoEnvironments(variables, bundle.environments, base);

    return [spread.base, ...spread.environments];
}

const BASE_ID = 'base';
const BASE_NAME = 'Base';

/**
 * What lives above the collections: the workspace file, environments, connections, notes, models
 * and GraphQL schemas.
 */
export function workspaceResourcesOf(bundle: WorkspaceBundle, sourceId: string): ImportResource[] {
    return [
        ...settingsOf(bundle, sourceId),
        ...environmentsOf(bundle).map((environment) => environmentOf(environment, sourceId)),
        ...bundle.connections.map((connection) => connectionOf(connection, sourceId)),
        ...bundle.docs.map((doc) => docOf(doc, sourceId)),
        ...bundle.models.map((model) => modelOf(model, sourceId)),
        ...bundle.graphqlSchemas.map((schema) => graphqlSchemaOf(schema, sourceId)),
    ];
}
