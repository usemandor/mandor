import type { WorkspaceData, WorkspaceFolderNode } from '@mandor/interop-core';

import { SECRET } from './all-formats.js';
import { SYNC_ITEMS } from './full-sync-items.js';
import { AUTHS, line, sampleLines, script } from './support/sample-parts.js';

/** How a folder places its items among its folders: `before` items, the folder, `after` items. */
function mixed(before: number, after: number): ('folder' | 'item')[] {
    return [...Array<'item'>(before).fill('item'), 'folder', ...Array<'item'>(after).fill('item')];
}

const GRAPHQL_FOLDER: WorkspaceFolderNode = {
    name: 'GraphQL',
    settings: {
        description: 'Consultas con esquema guardado.',
        variables: [{ name: 'limite', value: '5', enabled: true, secret: false }],
        auth: AUTHS.oauthPkce,
        headers: [line('X-Nivel', 'tres')],
        scripts: {
            onBeforeRequest: script('// nivel tres, antes', false),
            onResponse: script('// nivel tres, después', false),
        },
    },
    folders: [],
    items: SYNC_ITEMS.graphql,
};

const AUTH_FOLDER: WorkspaceFolderNode = {
    name: 'Autenticación',
    settings: {
        description: 'Una petición por cada forma de autenticar.',
        variables: [
            { name: 'clave', value: 'abc', enabled: true, secret: false },
            { name: 'claveVieja', value: 'xyz', enabled: false, secret: false },
        ],
        auth: AUTHS.apikeyHeader,
        headers: sampleLines('a2'),
        scripts: { onResponse: script('// nivel dos, después') },
    },
    folders: [GRAPHQL_FOLDER],
    items: SYNC_ITEMS.auths,
    sequence: mixed(4, 9),
};

const BODY_FOLDER: WorkspaceFolderNode = {
    name: 'Cuerpos',
    settings: {
        description: 'Una petición por cada tipo de cuerpo.',
        variables: [{ name: 'nivelUno', value: '1', enabled: true, secret: false }],
        auth: AUTHS.basic,
        headers: sampleLines('a1'),
        scripts: { onBeforeRequest: script('// nivel uno, antes') },
    },
    folders: [AUTH_FOLDER],
    items: SYNC_ITEMS.bodies,
    sequence: mixed(2, 6),
};

const STORE: WorkspaceFolderNode = {
    name: 'Tienda',
    settings: {
        description: 'Todo lo de la tienda.\n\nCon **markdown**.',
        variables: [
            { name: 'baseUrl', value: 'https://api.tienda.test', enabled: true, secret: false },
            { name: 'version', value: 'v2', enabled: false, secret: false },
        ],
        auth: AUTHS.awsv4,
        headers: [line('X-Tienda', '{{baseUrl}}'), line('X-Apagada', 'no', { enabled: false })],
        scripts: {
            onBeforeRequest: script("mandor.variables.set('inicio', Date.now());"),
            onResponse: script('// colección, después', false),
        },
    },
    folders: [BODY_FOLDER],
    items: SYNC_ITEMS.top,
    sequence: ['item', 'folder', 'item'],
};

const UTILITIES: WorkspaceFolderNode = {
    name: 'Utilidades',
    settings: {
        variables: [],
        headers: [],
    },
    folders: [],
    items: [
        {
            kind: 'request',
            name: 'salud',
            tags: [],
            body: {
                method: 'HEAD',
                url: '{{baseUrl}}/salud',
                summary: 'Si el servicio responde',
                operationId: 'salud',
            },
        },
        ...SYNC_ITEMS.grpc,
    ],
};

/**
 * Everything a workspace of Request holds, every field of the domain used and every variant of
 * it taken at least once: `sample-covers-domain.test.ts` fails when the domain grows beyond it.
 */
export const FULL_SYNC_WORKSPACE: WorkspaceData = {
    name: 'Tienda completa',
    connections: [],
    environments: [
        {
            id: 'produccion',
            name: 'Producción',
            variables: [
                { name: 'baseUrl', value: 'https://api.tienda.test', enabled: true, secret: false },
                { name: 'apiKey', value: SECRET, enabled: true, secret: true },
                { name: 'tiempo', value: '30', enabled: false, secret: false },
            ],
        },
        {
            id: 'pruebas',
            name: 'Pruebas',
            variables: [
                { name: 'baseUrl', value: 'http://localhost:8080', enabled: true, secret: false },
            ],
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
            title: 'Léeme de la tienda',
            text: '---\ntitle: Léeme de la tienda\n---\n# Tienda\n\nNotas con acentos y `código`.\n',
            body: '# Tienda\n\nNotas con acentos y `código`.\n',
        },
        {
            name: 'guia-de-uso.md',
            title: 'guia-de-uso',
            text: '# Guía\n\n1. Uno\n2. Dos\n',
            body: '# Guía\n\n1. Uno\n2. Dos\n',
            folder: ['Guías'],
        },
    ],
    collections: [STORE, UTILITIES],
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
    grpcDefinitions: [
        {
            id: 'pedidos',
            name: 'tienda.v1',
            files: [
                {
                    path: 'tienda/v1/pedidos.proto',
                    text: 'syntax = "proto3";\npackage tienda.v1;\n\nservice Pedidos {\n  rpc Crear(Pedido) returns (Pedido);\n}\n\nmessage Pedido {\n  string id = 1;\n  string cliente = 2;\n}\n',
                },
            ],
        },
    ],
    graphqlSchemas: [
        {
            id: 'tienda',
            name: 'Tienda',
            sdl: 'type Query {\n  pedidos(first: Int): [Pedido!]!\n}\n\ntype Pedido {\n  id: ID!\n  estado: String\n}\n',
        },
    ],
};
