import { createServer } from 'node:http';

import { answer } from './graphql-api.mjs';
import { ROUTES } from './replies.mjs';

/** The date every answer says it was given at. */
const DATE = 'Tue, 01 Dec 2026 10:42:00 GMT';

function routeOf(method, pathname) {
    const exact = `${method} ${pathname}`;

    return ROUTES[exact] ?? ROUTES[exact.replace(/\/[^/]+$/u, '/:id')];
}

async function bodyOf(request) {
    const chunks = await request.toArray();
    const text = Buffer.concat(chunks).toString('utf8');

    return request.headers['content-type']?.includes('json') ? JSON.parse(text) : text;
}

async function reply(request) {
    const url = new URL(request.url, 'http://127.0.0.1');
    const body = await bodyOf(request);

    if (url.pathname === '/graphql') {
        return { status: 200, body: await answer(body), headers: {} };
    }

    const route = routeOf(request.method, url.pathname);

    if (route === undefined) {
        return { status: 404, body: { error: 'Not found' }, headers: {} };
    }

    return route({ body, query: url.searchParams });
}

async function serve(request, response) {
    const { status, body, headers } = await reply(request);

    response.sendDate = false;
    response.writeHead(status, {
        ...(body === null ? {} : { 'content-type': 'application/json' }),
        date: DATE,
        ...headers,
    });
    response.end(body === null ? undefined : JSON.stringify(body));
}

/** The orders API of the pictures of Request. */
export function httpServer() {
    return createServer((request, response) => {
        void serve(request, response).catch((error) => {
            response.writeHead(500);
            response.end(error.message);
        });
    });
}
