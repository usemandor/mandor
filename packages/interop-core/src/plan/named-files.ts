import type { ResourcePlace } from '../resource/resource-place.js';

type Fields = Record<string, unknown>;

/** A kind of file the items of a workspace name by its id, and where an item says that id. */
export type NamedFile = {
    place: ResourcePlace;
    /** What the file is called on disk, after its id. */
    extension: string;
    named: (fields: Fields) => unknown;
    renamed: (fields: Fields, to: string) => Fields;
};

function callOf(fields: Fields): Fields {
    const call = fields['grpc'];

    return typeof call === 'object' && call !== null ? { ...call } : {};
}

export const NAMED_FILES: readonly NamedFile[] = [
    {
        place: 'graphql-schema',
        extension: '.graphql',
        named: (fields) => fields['schema'],
        renamed: (fields, to) => ({ ...fields, schema: to }),
    },
    {
        place: 'grpc-definition',
        extension: '.yaml',
        named: (fields) => callOf(fields)['definition'],
        renamed: (fields, to) => ({ ...fields, grpc: { ...callOf(fields), definition: to } }),
    },
];
