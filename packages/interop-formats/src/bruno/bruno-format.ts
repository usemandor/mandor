import type { InteropFormat } from '@mandor/interop-core';

import { BRUNO_ROOT_FILES, looksLikeBrunoFiles } from './document/sniff-bruno.js';

/**
 * Bruno as the app lists it. It reads a folder with one collection or several, in OpenCollection
 * (YAML) or in `.bru` files, and writes OpenCollection: `opencollection.yml`, a directory per
 * folder, a file per request or WebSocket connection and `environments/`. The codec loads when
 * an import or an export asks for it, never at startup, and never inside the renderer.
 */
export const brunoFormat: InteropFormat = {
    id: 'bruno',
    label: 'Bruno',
    reads: ['yml', 'bru', 'json'],
    roots: BRUNO_ROOT_FILES,
    marks: ['opencollection', '"type": "collection"', '"type":"collection"', 'meta {'],
    writes: ['yml'],
    scopes: ['collection', 'workspace'],
    input: 'folder',
    unwritten: {
        doc: 'noWorkspaceNotes',
        eventStream: 'noEventStreams',
        graphql: 'noGraphqlSockets',
        grpcConnection: 'noGrpcConnections',
        grpcMessage: 'noGrpcConnections',
        mqtt: 'noMqtt',
        mqttMessage: 'noMqtt',
        stomp: 'noStomp',
        stompMessage: 'noStomp',
        operation: 'noGraphqlOperations',
        socketio: 'noSocketio',
        socketioMessage: 'noSocketio',
    },
    unkept: {
        collection: {},
        folder: {},
        collectionOrder: 'collectionsByName',
        connections: 'connectionsInFirstCollection',
        connectionQueryOff: 'connectionQueryOffDropped',
        messagesNeedConnection: 'messagesNeedConnection',
        connectionSettings: 'connectionSettingsDropped',
        workspaceAuth: 'authMovedDown',
        workspaceName: 'workspaceNameDropped',
        globals: 'globalsMovedDown',
        disabledScripts: 'disabledScriptsDropped',
        writesScripts: true,
        request: {
            graphqlExamples: 'examplesDropped',
            schemas: 'schemasDropped',
            grpc: {
                definition: 'protoDropped',
                settings: 'settingsDropped',
                examples: 'examplesDropped',
            },
            settingsKept: [
                'timeoutMs',
                'followRedirects',
                'maxRedirects',
                'followAuthorizationOnRedirect',
                'encodeUrl',
            ],
            lost: {
                authCookie: 'authDetailsDropped',
                authPlace: 'authDetailsDropped',
                authPrefix: 'authDetailsDropped',
                exampleAuth: 'exampleDetailsDropped',
                exampleCookiesUnsaid: 'exampleCookiesAsHeaders',
                exampleDescription: 'exampleDetailsDropped',
                exampleSettings: 'exampleDetailsDropped',
                exampleTypeUnsaid: 'exampleTypeAsHeader',
                graphqlSchema: 'graphqlSchemaDropped',
                lineMeta: 'lineDetailsDropped',
                bodyOptional: 'bodyOptionalDropped',
                lineExplode: 'lineDetailsDropped',
                lineRequired: 'lineDetailsDropped',
                operationId: 'operationIdDropped',
                summary: 'summaryDropped',
                operationName: 'operationNameDropped',
            },
        },
        message: { byName: 'messagesInConnectionOfName', details: 'messageDetailsDropped' },
    },
    sniff: looksLikeBrunoFiles,
    load: async () => (await import('./bruno-codec.js')).brunoCodec,
};
