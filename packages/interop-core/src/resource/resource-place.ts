/**
 * Where a resource of an import lands. Connections have their own folder, environments theirs;
 * the collection, its folders and its items live in the collections of the workspace, `doc` is
 * one note of the workspace, `graphql-schema` one GraphQL schema it keeps, `grpc-definition`
 * one set of `.proto` files, `model` one JSON Schema
 * it names, `response` one response it shares, and `workspace` is the workspace file itself.
 */
export const RESOURCE_PLACES = [
    'collection',
    'connection',
    'doc',
    'environment',
    'folder',
    'globals',
    'graphql-schema',
    'grpc-definition',
    'item',
    'model',
    'response',
    'workspace',
] as const;

export type ResourcePlace = (typeof RESOURCE_PLACES)[number];
