import type { InteropFormat } from '@mandor/interop-core';

import { looksLikeInsomniaFiles } from './document/sniff-insomnia.js';

/**
 * Insomnia as the app lists it. It reads the collections of v4 (JSON or YAML) and v5 (YAML) and
 * writes v5, a file per collection with the environments of the workspace inside it, and the
 * WebSocket and Server-Sent Events connections in the first. The codec
 * loads when an import or an export asks for it, never at startup, and never inside the renderer.
 */
export const insomniaFormat: InteropFormat = {
    id: 'insomnia',
    label: 'Insomnia',
    reads: ['json', 'yaml', 'yml'],
    marks: ['insomnia.rest', '__export_format'],
    writes: ['yaml'],
    scopes: ['collection', 'workspace'],
    input: 'files',
    unwritten: {
        doc: 'noWorkspaceNotes',
        graphql: 'noGraphqlSockets',
        grpcConnection: 'noGrpcConnections',
        grpcMessage: 'noGrpcConnections',
        mqtt: 'noMqtt',
        mqttMessage: 'noMqtt',
        stomp: 'noStomp',
        stompMessage: 'noStomp',
        message: 'noWebsocketMessages',
        operation: 'noGraphqlOperations',
        socketio: 'socketioOwnKind',
        socketioMessage: 'socketioOwnKind',
    },
    unkept: {
        collection: {
            auth: 'authMovedDown',
            headers: 'headersMovedDown',
            scripts: 'scriptsNotCarried',
            disabledVariables: 'disabledVariablesDropped',
        },
        folder: { disabledVariables: 'disabledVariablesDropped' },
        connections: 'connectionsInFirstCollection',
        connectionSettings: 'connectionSettingsDropped',
        workspaceAuth: 'authMovedDown',
        workspaceName: 'workspaceNameDropped',
        globals: 'globalsMovedDown',
        environments: 'disabledVariablesDropped',
        secretMark: 'secretMarkDropped',
        disabledScripts: 'disabledScriptsDropped',
        writesScripts: true,
        request: {
            tags: 'tagsDropped',
            examples: 'examplesDropped',
            schemas: 'schemasDropped',
            grpc: {
                definition: 'protoDropped',
                settings: 'settingsDropped',
                examples: 'examplesDropped',
                auth: 'authNotWritten',
                scripts: 'scriptsNotCarried',
            },
            settingsKept: ['followRedirects', 'useCookieJar', 'encodeUrl'],
            lost: {
                authPlace: 'authDetailsDropped',
                fileFieldContentType: 'fileFieldTypeDropped',
                graphqlSchema: 'graphqlSchemaDropped',
                lineMeta: 'lineDetailsDropped',
                bodyOptional: 'bodyOptionalDropped',
                lineExplode: 'lineDetailsDropped',
                lineRequired: 'lineDetailsDropped',
                operationId: 'operationIdDropped',
                summary: 'summaryDropped',
                pathParamDescription: 'pathParamDetailsDropped',
                pathParamOff: 'pathParamDetailsDropped',
            },
        },
    },
    sniff: looksLikeInsomniaFiles,
    load: async () => (await import('./insomnia-codec.js')).insomniaCodec,
};
