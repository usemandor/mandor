import type { CollectionItem, Connection, GrpcDefinition } from '@mandor/schema';

import { jsonText } from './support/sample-parts.js';

/** Everything a gRPC connection says beside what every connection says. */
export const GRPC_OPTIONS: Partial<Connection> = {
    grpc: {
        definition: 'pedidos',
        authority: 'api.pasarela.test',
        deadlineMs: 30_000,
        includeDefaults: true,
        keepaliveMs: 20_000,
        maximumMessageSizeKiB: 512,
        verifyCertificate: false,
    },
};

/** One gRPC message with everything it can say, and one with no method yet. */
export const GRPC_MESSAGES: readonly CollectionItem[] = [
    {
        kind: 'grpc-message',
        name: 'pedir-lineas',
        tags: ['planta'],
        body: {
            method: 'tienda.v1.Pedidos/Seguir',
            payload: jsonText({ pedido: '1' }),
            payloadType: 'json',
            description: 'Pide las líneas de un pedido.',
            schema: jsonText({ type: 'object' }),
        },
    },
    {
        kind: 'grpc-message',
        name: 'sin-metodo',
        tags: [],
        body: { payload: 'de ad', payloadType: 'binary', binaryEncoding: 'hex' },
    },
];

/** The definition the connection names, as the workspace keeps it. */
export const GRPC_DEFINITIONS: readonly GrpcDefinition[] = [
    {
        id: 'pedidos',
        name: 'tienda.v1',
        files: [
            {
                path: 'tienda/v1/pedidos.proto',
                text: 'syntax = "proto3";\npackage tienda.v1;\n\nservice Pedidos {\n  rpc Seguir(stream Pedido) returns (stream Pedido);\n}\n\nmessage Pedido {\n  string id = 1;\n}\n',
            },
        ],
    },
];
