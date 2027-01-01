import { sniffSoleFile, type InteropFormat } from '@mandor/interop-core';

import { sniffAsyncapi } from './document/sniff-asyncapi.js';

/**
 * AsyncAPI as the app lists it. The parser weighs over ten megabytes of dependency tree: the
 * codec loads when an import or an export asks for it, never at startup, and never inside the
 * renderer.
 */
export const asyncapiFormat: InteropFormat = {
    id: 'asyncapi',
    label: 'AsyncAPI',
    reads: ['yaml', 'yml', 'json'],
    marks: ['asyncapi:', '"asyncapi"'],
    writes: ['yaml', 'yml'],
    json: true,
    scopes: ['collection'],
    beside: ['connection', 'doc'],
    input: 'file',
    unwritten: {
        eventStream: 'noEventStreams',
        graphql: 'noGraphqlSockets',
        grpcConnection: 'noGrpcConnections',
        grpcMessage: 'noGrpcConnections',
        operation: 'noGraphqlOperations',
    },
    unkept: {
        asServer: { connection: 'connectionAsServer' },
        connectionLost: {
            auth: 'connectionAuthDropped',
            credentials: 'connectionCredentialsDropped',
            dialing: 'connectionDialingDropped',
        },
        docs: 'docInDescription',
        writesScripts: false,
        namesModels: true,
        collection: { variables: 'noVariables', items: 'collectionNameAsFolder' },
        folder: {
            variables: 'noVariables',
            folders: 'foldersFlattened',
        },
        message: {
            acknowledgement: 'acknowledgementDropped',
            schemaUnreadable: 'schemaUnreadable',
        },
    },
    sniff: sniffSoleFile(sniffAsyncapi),
    // Writing tells which samples nobody wrote by making them again, with the same generator.
    load: async () => {
        const [{ asyncapiCodec }] = await Promise.all([
            import('./asyncapi-codec.js'),
            import('@mandor/validate').then(({ loadSchemaToValue }) => loadSchemaToValue()),
        ]);

        return asyncapiCodec;
    },
};
