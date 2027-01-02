import type { WorkspaceData, WorkspaceFolderNode } from '@mandor/interop-core';
import type { CollectionItem } from '@mandor/schema';

import { SECRET } from './all-formats.js';
import { ASYNC_CONNECTIONS } from './full-async-connections.js';
import { GRPC_DEFINITIONS, GRPC_MESSAGES } from './full-async-grpc.js';
import { STOMP_MESSAGES } from './full-async-stomp.js';
import { AUTHS, jsonText, sampleLines, script } from './support/sample-parts.js';

function message(name: string, tags: string[], body: Record<string, unknown>): CollectionItem {
    return { kind: 'message', name, tags, body: { channel: 'pedidos', ...body } };
}

function socketIoMessage(
    name: string,
    tags: string[],
    body: Record<string, unknown>,
): CollectionItem {
    return { kind: 'socketio', name, tags, body };
}

function mqttMessage(name: string, tags: string[], body: Record<string, unknown>): CollectionItem {
    return { kind: 'mqtt', name, tags, body };
}

function operation(name: string, tags: string[], body: Record<string, unknown>): CollectionItem {
    return { kind: 'operation', name, tags, body };
}

/** One message for each kind of payload, the first with everything a message can say. */
const MESSAGES: readonly CollectionItem[] = [
    message('registrar-pedido', ['pedidos', 'escritura'], {
        // Pretty-printed, as the schema below: a spec format keeps the value, not its spaces.
        payload: jsonText({ id: 1, cliente: 'Ñandú' }),
        payloadType: 'json',
        description: 'Registra un pedido.\n\nCon **markdown**.',
        schema: jsonText({ type: 'object', properties: { id: { type: 'integer' } } }),
    }),
    message('saludo', [], { payload: 'hola, ñandú', payloadType: 'text' }),
    message('imagen', ['binario'], {
        payload: 'iVBORw0KGgo=',
        payloadType: 'binary',
        binaryEncoding: 'base64',
    }),
    socketIoMessage('anunciar-pedido', ['vivo'], {
        event: 'pedido:nuevo',
        payload: jsonText({ id: 1 }),
        payloadType: 'json',
        description: 'Anuncia el pedido.',
        schema: jsonText({ type: 'object' }),
        expectAck: { enabled: true, timeoutMs: 2500 },
    }),
    socketIoMessage('saludar', [], {
        payload: 'de ad be ef',
        payloadType: 'binary',
        binaryEncoding: 'hex',
        expectAck: { enabled: false, timeoutMs: 1000 },
    }),
    mqttMessage('publicar-lectura', ['sensores'], {
        topic: 'planta/{{sala}}/temperatura',
        payload: jsonText({ grados: 21 }),
        payloadType: 'json',
        description: 'Publica una lectura.',
        schema: jsonText({ type: 'object' }),
        qos: 1,
        retain: true,
        properties: {
            contentType: 'application/json',
            responseTopic: 'planta/respuestas',
            correlationData: 'lectura-1',
            messageExpirySeconds: 60,
            userProperties: sampleLines('u'),
        },
    }),
    mqttMessage('apagar', [], {
        topic: 'planta/orden',
        payload: '00 ff',
        payloadType: 'binary',
        binaryEncoding: 'hex',
        qos: 2,
        retain: false,
    }),
    mqttMessage('latido', [], {
        topic: 'planta/latido',
        payload: 'vivo',
        payloadType: 'text',
        qos: 0,
    }),
];

const COUNT = operation('contar', ['vivo'], {
    graphql: {
        query: 'subscription Contar($hasta: Int!) { count(to: $hasta) }',
        variables: '{ "hasta": 3 }',
        operationName: 'Contar',
    },
    description: 'Cuenta hasta tres.',
});

const STATE = operation('estado', [], { graphql: { query: '{ estado }', variables: '' } });

const ARCHIVE: WorkspaceFolderNode = {
    name: 'Archivo',
    settings: {
        description: 'Nivel tres.',
        headers: [],
        variables: [{ name: 'limite', value: '5', enabled: true, secret: false }],
        scripts: {
            onBeforeRequest: script('// nivel tres, antes', false),
            onResponse: script('// nivel tres, después', false),
        },
    },
    folders: [],
    items: [message('antiguo', [], { payload: '{}', payloadType: 'json' })],
};

const OUTGOING: WorkspaceFolderNode = {
    name: 'Salientes',
    settings: {
        description: 'Nivel dos.',
        headers: [],
        variables: [
            { name: 'sala', value: 'a', enabled: true, secret: false },
            { name: 'salaVieja', value: 'b', enabled: false, secret: false },
        ],
        scripts: { onResponse: script('// nivel dos, después', true) },
    },
    folders: [ARCHIVE],
    items: [STATE],
    sequence: ['item', 'folder'],
};

const INCOMING: WorkspaceFolderNode = {
    name: 'Entrantes',
    settings: {
        description: 'Nivel uno.',
        headers: [],
        variables: [{ name: 'nivelUno', value: '1', enabled: true, secret: false }],
        scripts: { onBeforeRequest: script('// nivel uno, antes', true) },
    },
    folders: [OUTGOING],
    items: [COUNT],
};

const ORDERS: WorkspaceFolderNode = {
    name: 'Pedidos',
    settings: {
        description: 'Todo lo de los pedidos.\n\nCon **markdown**.',
        headers: [],
        variables: [
            { name: 'baseUrl', value: 'https://api.pasarela.test', enabled: true, secret: false },
            { name: 'version', value: 'v2', enabled: false, secret: false },
        ],
        scripts: {
            onBeforeRequest: script("mandor.variables.set('inicio', Date.now());", true),
            onResponse: script('// colección, después', false),
        },
    },
    folders: [INCOMING],
    items: MESSAGES,
    sequence: ['item', 'folder', 'item', 'item', 'item', 'item', 'item', 'item', 'item'],
};

const NOTICES: WorkspaceFolderNode = {
    name: 'Avisos',
    settings: { variables: [], headers: [] },
    folders: [],
    items: [
        message('aviso', [], {
            payload: 'hay pedidos',
            payloadType: 'binary',
            binaryEncoding: 'text',
        }),
        ...STOMP_MESSAGES,
        ...GRPC_MESSAGES,
    ],
};

/**
 * Everything a workspace of Realtime holds, every field of the domain used and every variant of
 * it taken at least once: `sample-covers-domain.test.ts` fails when the domain grows beyond it.
 */
export const FULL_ASYNC_WORKSPACE: WorkspaceData = {
    name: 'Pasarela completa',
    connections: ASYNC_CONNECTIONS,
    grpcDefinitions: GRPC_DEFINITIONS,
    environments: [
        {
            id: 'produccion',
            name: 'Producción',
            variables: [
                { name: 'token', value: SECRET, enabled: true, secret: true },
                { name: 'sala', value: 'general', enabled: true, secret: false },
                { name: 'vieja', value: 'no', enabled: false, secret: false },
            ],
        },
        {
            id: 'pruebas',
            name: 'Pruebas',
            variables: [{ name: 'sala', value: 'pruebas', enabled: true, secret: false }],
        },
    ],
    auth: AUTHS.bearer,
    globals: [
        { name: 'region', value: 'eu', enabled: true, secret: false },
        { name: 'zona', value: 'oeste', enabled: false, secret: false },
        { name: 'globalSecreto', value: '', enabled: true, secret: true },
    ],
    docs: [
        {
            name: 'leeme.md',
            title: 'Léeme de la pasarela',
            text: '---\ntitle: Léeme de la pasarela\n---\n# Pasarela\n\nNotas con acentos y `código`.\n',
            body: '# Pasarela\n\nNotas con acentos y `código`.\n',
        },
        {
            name: 'guia-de-uso.md',
            title: 'guia-de-uso',
            text: '# Guía\n\n1. Uno\n2. Dos\n',
            body: '# Guía\n\n1. Uno\n2. Dos\n',
            folder: ['Guías'],
        },
    ],
    collections: [ORDERS, NOTICES],
    models: [
        {
            name: 'Pedido',
            description: 'Lo que un cliente encarga',
            schema: '{\n  // Una línea por cada artículo.\n  "type": "object",\n  "properties": { "lineas": { "type": "array", "items": { "$ref": "Linea" } } }\n}',
        },
        {
            name: 'Linea',
            schema: '{"type":"object","properties":{"pedido":{"$ref":"Pedido"}}}',
            folder: ['Ventas', 'Detalle'],
        },
    ],
    graphqlSchemas: [
        {
            id: 'pasarela',
            name: 'Pasarela',
            sdl: 'type Subscription {\n  count(to: Int!): Int!\n}\n\ntype Query {\n  estado: String\n}\n',
        },
    ],
};
