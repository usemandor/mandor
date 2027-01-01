import type { CollectionItem, RequestLine } from '@mandor/schema';

import {
    AUTHS,
    fullLine,
    jsonText,
    line,
    sampleLines,
    script,
    SETTINGS,
    SETTINGS_AUTO,
    SETTINGS_OLD,
} from './support/sample-parts.js';
import { EXAMPLE_SAVED } from './support/sample-saved-answer.js';

/** The segments of a url that its path rows stand for: a row of the sample with no segment would be an orphan. */
function segmentsOf(prefix: string): string {
    return sampleLines(prefix)
        .map(({ key }) => `/:${key}`)
        .join('');
}

const PATH_PARAMS = segmentsOf('p');
const PATH_PARAMS_GRAPHQL = segmentsOf('gp');

const COOKIE = {
    name: 'sesion',
    value: 'abc123',
    domain: 'tienda.test',
    path: '/',
    expires: '2030-01-01T00:00:00.000Z',
    httpOnly: true,
    secure: true,
} as const;

/** The path rows of an example: the ones its request has, as an example changes them. */
function examplePathRows(prefix: string): RequestLine[] {
    return [fullLine('id', 'integer'), ...sampleLines(prefix)];
}

/** What an example changes of every request: a body is for an HTTP request, a query for a GraphQL one. */
const EXAMPLE_CHANGES = {
    query: [...sampleLines('ejq'), line('ejq-sin-igual', '', { bare: true })],
    headers: sampleLines('ejh'),
    auth: AUTHS.digest,
    settings: SETTINGS,
    description: 'El pedido que produjo esta respuesta.',
} as const;

const LOCATION_SAID = { description: 'Dónde queda.', schema: jsonText({ type: 'string' }) };

/** A saved response with all it can say, and the overrides of the request it answers. */
function exampleFull(request: Record<string, unknown>): Record<string, unknown> {
    return {
        name: 'Pedido creado',
        description: 'El pedido queda en estado nuevo.',
        responseDescription: 'Pedido creado y pendiente de pago',
        status: '201',
        contentType: 'application/json',
        body: jsonText({ id: 42, estado: 'nuevo' }),
        headers: [
            { name: 'X-Request-Id', value: 'abc' },
            { name: 'Location', value: '/pedidos/42', ...LOCATION_SAID },
        ],
        cookies: [
            { ...COOKIE, sameSite: 'strict' },
            { ...COOKIE, name: 'idioma', httpOnly: false, secure: false, sameSite: 'lax' },
            { ...COOKIE, name: 'tema', sameSite: 'none' },
        ],
        request: { ...EXAMPLE_CHANGES, ...request },
        schema: jsonText({ type: 'object', properties: { id: { type: 'integer' } } }),
    };
}

const EXAMPLE_HTTP = exampleFull({
    pathParams: examplePathRows('p'),
    body: { type: 'urlencoded', fields: sampleLines('eju') },
});

const EXAMPLE_GRAPHQL = exampleFull({
    pathParams: examplePathRows('gp'),
    graphql: { query: '{ pedidos { id } }', variables: '{"a":1}', operationName: 'Pedidos' },
});

/** A type no kind of body says alone: a format with no field for it writes it as a header. */
const EXAMPLE_ERROR = {
    name: 'Falta el cliente',
    status: '422',
    contentType: 'application/problem+json',
    body: jsonText({ title: 'cliente requerido' }),
} as const;

/** The overrides of an example can change the body to any kind a request has. */
function exampleWithBody(name: string, body: Record<string, unknown>): Record<string, unknown> {
    return { name, status: '200', contentType: 'application/json', body: '{}', request: { body } };
}

/** A file field and a binary body with all they say: an old path, and the choice of a person. */
const PHOTO = {
    ...line('foto', 'adjuntos/foto.png'),
    kind: 'file',
    local: { id: 'foto' },
} as const;
const DATA = { type: 'binary', file: 'adjuntos/datos.bin', local: { id: 'datos' } } as const;

const EXAMPLES_BY_BODY = [
    exampleWithBody('Sin cuerpo', { type: 'none' }),
    exampleWithBody('Con json', { type: 'json', content: '{"a":1}' }),
    exampleWithBody('Con texto', { type: 'text', content: 'hola' }),
    exampleWithBody('Con xml', { type: 'xml', content: '<a/>' }),
    exampleWithBody('Con formulario', {
        type: 'form',
        fields: [
            { ...line('nombre', 'Ana'), kind: 'text' },
            { ...PHOTO, contentType: 'image/png' },
            { ...fullLine('nota', 'string'), kind: 'text' },
        ],
    }),
    exampleWithBody('Con binario', DATA),
];

const FULL_REQUEST: CollectionItem = {
    kind: 'request',
    name: 'crear-pedido',
    tags: ['pedidos', 'escritura'],
    body: {
        method: 'POST',
        url: `{{baseUrl}}/pedidos/:id${PATH_PARAMS}`,
        query: [
            ...sampleLines('q'),
            line('wsdl', '', { bare: true }),
            line('lista', 'a', {
                enabled: false,
                required: false,
                schema: '{"type":"array","items":{"type":"string"}}',
                explode: true,
            }),
        ],
        headers: [...sampleLines('h'), line('Content-Type', 'application/merge-patch+json')],
        pathParams: [line('id', '42', { description: 'El pedido' }), ...sampleLines('p')],
        body: { type: 'json', content: jsonText({ cliente: 'Ñandú', total: 12.5 }) },
        bodySchema: '{"type":"object","properties":{"cliente":{"type":"string"}}}',
        bodyRequired: false,
        examples: [EXAMPLE_HTTP, EXAMPLE_ERROR, EXAMPLE_SAVED, ...EXAMPLES_BY_BODY],
        settings: SETTINGS,
        description: 'Crea un pedido.\n\nSegundo párrafo con **markdown** y `código`.',
        auth: AUTHS.bearer,
        scripts: {
            onBeforeRequest: script("mandor.variables.set('t', Date.now());", true),
            onResponse: script('mandor.test("creado", () => true);', false),
        },
    },
};

const LIST_REQUEST: CollectionItem = {
    kind: 'request',
    name: 'listar-pedidos',
    tags: [],
    body: { method: 'GET', url: '{{baseUrl}}/pedidos', settings: SETTINGS_OLD },
};

const DELETE_REQUEST: CollectionItem = {
    kind: 'request',
    name: 'borrar-pedido',
    tags: ['pedidos'],
    body: { method: 'DELETE', url: '{{baseUrl}}/pedidos/42', settings: SETTINGS_AUTO },
};

function requestOf(name: string, body: Record<string, unknown>): CollectionItem {
    return {
        kind: 'request',
        name,
        tags: [],
        body: { method: 'POST', url: `{{baseUrl}}/x/${name}`, ...body },
    };
}

/** One request per kind of body, the parts of a form of both kinds included. */
const BODY_ITEMS: readonly CollectionItem[] = [
    requestOf('cuerpo-ninguno', { body: { type: 'none' } }),
    requestOf('cuerpo-json', {
        body: { type: 'json', content: jsonText({ a: [1, 2, { b: null }] }) },
    }),
    requestOf('cuerpo-texto', { body: { type: 'text', content: 'línea uno\nlínea dos\n' } }),
    requestOf('cuerpo-xml', { body: { type: 'xml', content: '<pedido id="1"><linea/></pedido>' } }),
    requestOf('cuerpo-urlencoded', { body: { type: 'urlencoded', fields: sampleLines('u') } }),
    requestOf('cuerpo-multipart', {
        body: {
            type: 'form',
            fields: [
                { ...line('nombre', 'Ana'), kind: 'text' },
                { ...PHOTO, contentType: 'image/{{format}}' },
                { ...fullLine('nota', 'string'), kind: 'text' },
            ],
        },
    }),
    requestOf('cuerpo-binario', {
        body: DATA,
    }),
    // The same method and address as `cuerpo-json`: a document with one operation for each keeps one.
    requestOf('cuerpo-json-repetido', {
        url: '{{baseUrl}}/x/cuerpo-json',
        body: { type: 'json', content: jsonText({ otra: true }) },
    }),
];

/** One request per way to authenticate, each with the auth it says. */
const AUTH_ITEMS: readonly CollectionItem[] = Object.entries(AUTHS).map(([name, auth]) =>
    requestOf(`auth-${name}`, { method: 'GET', auth }),
);

const GRAPHQL_REQUEST: CollectionItem = {
    kind: 'graphql',
    name: 'consulta-pedidos',
    tags: ['graphql'],
    body: {
        url: `{{baseUrl}}/graphql/:id${PATH_PARAMS_GRAPHQL}`,
        query: [...sampleLines('gq'), line('gq-sin-igual', '', { bare: true })],
        headers: sampleLines('gh'),
        pathParams: [line('id', '7'), ...sampleLines('gp')],
        graphql: {
            query: 'query Pedidos($n: Int) { pedidos(first: $n) { id estado } }',
            // The text a JSON object keeps once it is read and written as the object it is.
            variables: '{\n  "n": 5\n}',
            operationName: 'Pedidos',
        },
        schema: 'tienda',
        examples: [EXAMPLE_GRAPHQL],
        settings: SETTINGS,
        description: 'Los pedidos, por GraphQL.',
        auth: AUTHS.bearer,
        scripts: {
            onBeforeRequest: script('mandor.variables.set("g", 1);', false),
            onResponse: script('// después de la consulta', true),
        },
    },
};

const GRAPHQL_BARE: CollectionItem = {
    kind: 'graphql',
    name: 'consulta-sin-nombre',
    tags: [],
    body: { url: '{{baseUrl}}/graphql', graphql: { query: '{ __typename }', variables: '' } },
};

/** A gRPC call with everything one can decide of it, and an answer it saved. */
const GRPC_REQUEST: CollectionItem = {
    kind: 'grpc',
    name: 'llamar-pedidos',
    tags: ['grpc'],
    body: {
        url: 'grpcs://pedidos.tienda.test:443',
        headers: sampleLines('rh'),
        scripts: {
            onBeforeRequest: script('mandor.variables.set("r", 1);', false),
            onResponse: script('// después de la llamada', true),
        },
        grpc: {
            method: 'tienda.v1.Pedidos/Crear',
            message: jsonText({ cliente: 'Ana' }),
            definition: 'pedidos',
            authority: 'pedidos.tienda.test',
            deadlineMs: 5000,
            connectTimeoutMs: 2000,
            includeDefaults: false,
            keepaliveMs: 30000,
        },
        examples: [
            {
                name: 'creado',
                status: '0',
                contentType: 'application/json',
                body: jsonText({ id: '42' }),
            },
            exampleFull({
                pathParams: [],
                grpc: {
                    method: 'tienda.v1.Pedidos/Crear',
                    message: jsonText({ cliente: 'Eva' }),
                    definition: 'pedidos',
                    authority: 'otra.tienda.test',
                    deadlineMs: 100,
                    connectTimeoutMs: 200,
                    includeDefaults: false,
                    keepaliveMs: 10000,
                },
            }),
        ],
        description: 'Crea un pedido por gRPC.',
        auth: AUTHS.bearer,
    },
};

export const SYNC_ITEMS = {
    grpc: [GRPC_REQUEST],
    top: [FULL_REQUEST, LIST_REQUEST],
    bodies: BODY_ITEMS,
    auths: AUTH_ITEMS,
    graphql: [GRAPHQL_REQUEST, GRAPHQL_BARE, DELETE_REQUEST],
} as const;
