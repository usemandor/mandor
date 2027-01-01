import type { ResourcePlace } from '../resource/resource-place.js';

type Fields = Record<string, unknown>;

/**
 * A kind of file the items and connections of a workspace name by its id, and where each says that
 * id.
 */
export type NamedFile = {
    place: ResourcePlace;
    /** What the file is called on disk, after its id. */
    extension: string;
    named: (fields: Fields) => unknown;
    renamed: (fields: Fields, to: string) => Fields;
};

/** The settings a transport keeps under its own key; an empty record when there are none. */
function settingsOf(fields: Fields, key: 'graphql' | 'grpc'): Fields {
    const settings = fields[key];

    return typeof settings === 'object' && settings !== null ? { ...settings } : {};
}

/** An operation says its schema at the top; a connection, among its settings of GraphQL. */
function namedSchema(fields: Fields): unknown {
    return fields['schema'] ?? settingsOf(fields, 'graphql')['schema'];
}

function renamedSchema(fields: Fields, to: string): Fields {
    if (fields['schema'] !== undefined) {
        return { ...fields, schema: to };
    }

    return { ...fields, graphql: { ...settingsOf(fields, 'graphql'), schema: to } };
}

export const NAMED_FILES: readonly NamedFile[] = [
    {
        place: 'graphql-schema',
        extension: '.graphql',
        named: namedSchema,
        renamed: renamedSchema,
    },
    {
        place: 'grpc-definition',
        extension: '.yaml',
        named: (fields) => settingsOf(fields, 'grpc')['definition'],
        renamed: (fields, to) => ({
            ...fields,
            grpc: { ...settingsOf(fields, 'grpc'), definition: to },
        }),
    },
];
