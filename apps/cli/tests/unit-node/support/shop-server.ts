import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

/** The secrets the server of the examples takes: what `MANDOR_VAR_*` has to hand them. */
export const CLIENT_SECRET = 'client-secret-of-the-examples';
export const PASSWORD = 'password-of-the-examples';

type Asked = { authorization: string; body: string; route: string };
type Told = { status: number; body?: unknown };

const ORDER = { id: 'ord-1', status: 'pending', items: [{ sku: 'tea', quantity: 2 }] };
const UNAUTHORIZED = { status: 401, body: { error: 'unauthorized' } };

function read(text: string): Record<string, unknown> {
    return JSON.parse(text) as Record<string, unknown>;
}

function granted({ body }: Asked): Told {
    const form = new URLSearchParams(body);

    return form.get('client_id') === 'shop-web' && form.get('client_secret') === CLIENT_SECRET
        ? { status: 200, body: { access_token: 'tok-1', token_type: 'Bearer', expires_in: 3600 } }
        : UNAUTHORIZED;
}

function loggedIn({ body }: Asked): Told {
    const { email, password } = read(body);

    return email === 'buyer@example.com' && password === PASSWORD
        ? { status: 200, body: { token: 'session-1' } }
        : UNAUTHORIZED;
}

function profile({ authorization }: Asked): Told {
    return authorization === 'Bearer session-1'
        ? { status: 200, body: { email: 'buyer@example.com' } }
        : UNAUTHORIZED;
}

function created({ body }: Asked): Told {
    const { items } = read(body);

    return Array.isArray(items) && items.length > 0
        ? { status: 201, body: ORDER }
        : { status: 400, body: { error: 'items must not be empty' } };
}

const OPEN_ROUTES: Record<string, (asked: Asked) => Told> = {
    'POST /auth/token': granted,
    'POST /auth/login': loggedIn,
    'GET /me': profile,
};

/** The routes that ask for the token of the client. */
const ORDER_ROUTES: Record<string, (asked: Asked) => Told> = {
    'POST /orders': created,
    'GET /orders/ord-1': () => ({ status: 200, body: ORDER }),
    'DELETE /orders/ord-1': () => ({ status: 204 }),
};

function answerTo(asked: Asked): Told {
    const open = OPEN_ROUTES[asked.route];

    if (open !== undefined) {
        return open(asked);
    }

    if (asked.authorization !== 'Bearer tok-1') {
        return UNAUTHORIZED;
    }

    return ORDER_ROUTES[asked.route]?.(asked) ?? { status: 404, body: { error: 'not found' } };
}

function serve(request: IncomingMessage, response: ServerResponse): void {
    const chunks: string[] = [];

    request.setEncoding('utf8');
    request.on('data', (chunk: string) => chunks.push(chunk));
    request.on('end', () => {
        const [path = ''] = (request.url ?? '').split('?');
        const told = answerTo({
            authorization: request.headers.authorization ?? '',
            body: chunks.join(''),
            route: `${request.method ?? ''} ${path}`,
        });

        response.writeHead(told.status, { 'content-type': 'application/json' });
        response.end(told.body === undefined ? undefined : JSON.stringify(told.body));
    });
}

/** The API the examples of the skill are written against, on a loopback port. */
export async function startShopServer(): Promise<{ url: string; close: () => Promise<void> }> {
    const server = createServer(serve);

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));

    const { port } = server.address() as AddressInfo;

    return {
        url: `http://127.0.0.1:${String(port)}`,
        close: async () => {
            server.closeAllConnections();
            await new Promise((resolve) => server.close(resolve));
        },
    };
}
