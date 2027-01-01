import type { RequestLine } from '@mandor/schema';

import { AUTHS, fullLine, jsonText, line, sampleLines, SETTINGS } from './sample-parts.js';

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
export function examplePathRows(prefix: string): RequestLine[] {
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
export function exampleFull(request: Record<string, unknown>): Record<string, unknown> {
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
