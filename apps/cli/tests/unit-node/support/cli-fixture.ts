import { EventEmitter, once } from 'node:events';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { forgetSessionSecrets } from '@mandor/runner';
import {
    createEnvironment,
    createRequestItem,
    GRAPHQL_REQUEST_ITEM_KIND,
    type GraphqlRequestItem,
    type RequestItem,
} from '@mandor/schema';
import {
    collectionDir,
    createWorkspace,
    rememberOrigin,
    type StoredOrigin,
    writeDefaultEnvironment,
    writeEnvironment,
    writeItem,
    writeRepoTree,
} from '@mandor/store-fs';

export const WORKSPACE = 'payments';

/** What the local server took: the method, url, headers and body of each request, in order. */
type Received = {
    body: string;
    headers: IncomingMessage['headers'];
    method: string;
    url: string;
};

/**
 * A machine as the CLI finds it: the folder of the data of both apps, each remembering its
 * origin "Local"; a workspace of Request whose environment points at a local server, and one of
 * Realtime.
 */
export type CliFixture = {
    appData: string;
    root: string;
    realtimeRoot: string;
    /** Where the local server listens: what `{{baseUrl}}` of the environment "Local" is. */
    origin: string;
    received: Received[];
    /** The url of each request whose caller hung up before it was answered. */
    dropped: string[];
    /**
     * Resolve once the server has taken a request of a url, and once its caller hung up on it.
     * Heard from the server itself: how long the program takes to get there is nobody's guess.
     */
    arrived: (url: string) => Promise<void>;
    hungUp: (url: string) => Promise<void>;
    /** A request item at `path`, its fields over a blank request, wearing `tags`. */
    request: (
        path: string,
        fields?: Partial<RequestItem>,
        tags?: readonly string[],
    ) => Promise<void>;
    /** A request of GraphQL at `path`, its fields as they come. */
    graphql: (path: string, fields: Omit<Partial<GraphqlRequestItem>, 'name'>) => Promise<void>;
    /** A file under the collections of the workspace of Request, written as it comes. */
    file: (path: string, text: string) => Promise<void>;
    stop: () => Promise<void>;
};

/** Remembers an origin as an app does: Electron makes the folder of its data before it writes. */
export async function rememberIn(userData: string, origin: StoredOrigin): Promise<void> {
    await mkdir(userData, { recursive: true });
    await rememberOrigin(userData, origin);
}

/** What `/token` grants whoever asks: the token of a level of OAuth2 with client credentials. */
const ISSUED = { access_token: 'issued', token_type: 'Bearer', expires_in: 60 };

/**
 * The body the server answers a url with when it is not what the request carried; `/hero-errors`
 * is a 200 whose operation of GraphQL failed inside it.
 */
const BODY_OF_URL: Record<string, unknown> = {
    '/token': ISSUED,
    '/hero-errors': { data: null, errors: [{ message: 'no such hero' }] },
};

/**
 * `/too-large` is a 200 of GraphQL that failed inside, padded past what is read to look for it:
 * built when it is asked for, not kept, because it weighs more than 16 MiB.
 */
const PAD_BYTES = 17 * 1024 * 1024;

const TEXT_OF_URL: Record<string, () => string> = {
    '/too-large': () =>
        JSON.stringify({
            data: { pad: 'x'.repeat(PAD_BYTES) },
            errors: [{ message: 'no such hero' }],
        }),
};

/** The status the server answers a url with when it is not a 200: a server that fails. */
const STATUS_OF_URL: Record<string, number> = { '/boom': 500 };

/**
 * Every request is answered with what it carried, but `/slow`, which the test ends, `/cut`, gone
 * halfway through its body, `/token`,
 * which grants a token, `/boom`, which fails with a 500, `/hero-errors`, which says in a 200
 * that its operation of GraphQL failed, and `/too-large`, which says it in a 200 too large to read.
 */
/** Writes two events, the second with the token it was handed; `/events/open` never ends. */
function streamed(request: IncomingMessage, response: ServerResponse): void {
    const token = request.headers['x-token'] ?? 'none';

    response.writeHead(200, { 'content-type': 'text/event-stream' });
    response.write('data: one\n\n');
    response.write(`event: tick\ndata: two ${String(token)}\n\n`);

    if (request.url !== '/events/open') {
        response.end();
    }
}

function answer(request: IncomingMessage, response: ServerResponse): void {
    const echoed = { url: request.url, headers: request.headers };

    if (request.url === '/slow') {
        return;
    }

    if (request.url === '/cut') {
        response.writeHead(200, { 'content-type': 'application/json', 'content-length': '100' });
        response.write('{"half":', () => response.destroy());

        return;
    }

    response.writeHead(STATUS_OF_URL[request.url ?? ''] ?? 200, {
        'content-type': 'application/json',
    });
    response.end(
        TEXT_OF_URL[request.url ?? '']?.() ??
            JSON.stringify(BODY_OF_URL[request.url ?? ''] ?? echoed),
    );
}

/** Resolves at once when it already happened, else when the server says it does. */
async function heardOf(heard: EventEmitter, event: string, already: boolean): Promise<void> {
    if (!already) {
        await once(heard, event);
    }
}

async function serve(
    received: Received[],
    dropped: string[],
    heard: EventEmitter,
): Promise<{ server: Server; origin: string }> {
    const server = createServer((request, response) => {
        const taken: Received = {
            body: '',
            headers: request.headers,
            method: request.method ?? '',
            url: request.url ?? '',
        };

        received.push(taken);
        heard.emit(`arrived ${taken.url}`);
        request.setEncoding('utf8');
        request.on('data', (chunk: string) => {
            taken.body += chunk;
        });
        response.on('close', () => {
            if (!response.writableEnded) {
                dropped.push(request.url ?? '');
                heard.emit(`dropped ${request.url ?? ''}`);
            }
        });
        request.on('end', () => {
            const reply = request.url?.startsWith('/events') === true ? streamed : answer;

            reply(request, response);
        });
    });

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));

    const { port } = server.address() as AddressInfo;

    return { server, origin: `http://127.0.0.1:${String(port)}` };
}

async function repoAt(root: string): Promise<void> {
    await mkdir(root, { recursive: true });
    await writeRepoTree(root, 'Demo');
}

/** The environment of the workspace of Request: what of a fixture names its server. */
export async function writeLocalEnvironment(root: string, origin: string): Promise<void> {
    await writeEnvironment(
        root,
        WORKSPACE,
        createEnvironment({
            id: 'local',
            name: 'Local',
            variables: [
                { name: 'baseUrl', value: origin, enabled: true, secret: false },
                { name: 'token', value: '', enabled: true, secret: true },
            ],
        }),
    );
}

/** Where the two repos of a fixture lie. */
type Roots = Pick<CliFixture, 'root' | 'realtimeRoot'>;

/** Writes the two repos as a new machine holds them, the environment of Request at `origin`. */
async function writeRepos({ root, realtimeRoot }: Roots, origin: string): Promise<void> {
    await repoAt(root);
    await repoAt(realtimeRoot);
    await createWorkspace(root, { id: WORKSPACE, name: 'Payments', kind: 'sync' });
    await writeLocalEnvironment(root, origin);
    await writeDefaultEnvironment(root, WORKSPACE, 'local');
    await createWorkspace(realtimeRoot, { id: 'chat', name: 'Chat', kind: 'async' });
}

/** A fixture whose repos `lay` leaves on disk. */
export async function startCliFixture(lay = writeRepos): Promise<CliFixture> {
    const dir = await mkdtemp(join(tmpdir(), 'mandor-cli-'));
    const appData = join(dir, 'app-data');
    const received: Received[] = [];
    const dropped: string[] = [];
    const heard = new EventEmitter();
    const { server, origin } = await serve(received, dropped, heard);
    const root = join(dir, 'request');
    const realtimeRoot = join(dir, 'realtime');
    const local = { id: 'local', name: 'Local', kind: 'local' } as const;

    await lay({ root, realtimeRoot }, origin);
    await rememberIn(join(appData, '@mandor', 'sync'), { ...local, root });
    await rememberIn(join(appData, '@mandor', 'async'), { ...local, root: realtimeRoot });

    return {
        appData,
        root,
        realtimeRoot,
        origin,
        received,
        dropped,
        arrived: (url) =>
            heardOf(
                heard,
                `arrived ${url}`,
                received.some((each) => each.url === url),
            ),
        hungUp: (url) => heardOf(heard, `dropped ${url}`, dropped.includes(url)),
        request: async (path, fields = {}, tags = []) => {
            const { name, ...body } = { ...createRequestItem({ name: path }), ...fields };

            await writeItem(root, WORKSPACE, path, {
                kind: 'request',
                name,
                tags: [...tags],
                body,
            });
        },
        graphql: async (path, fields) => {
            await writeItem(root, WORKSPACE, path, {
                kind: GRAPHQL_REQUEST_ITEM_KIND,
                name: path,
                tags: [],
                body: fields,
            });
        },
        file: async (path, text) => {
            const file = join(collectionDir(root, WORKSPACE), path);

            await mkdir(dirname(file), { recursive: true });
            await writeFile(file, text);
        },
        stop: async () => {
            forgetSessionSecrets();
            server.closeAllConnections();
            await new Promise((resolve) => server.close(resolve));
            await rm(dir, { recursive: true, force: true, maxRetries: 5 });
        },
    };
}

/** A collection "Orders" with two requests: Create, then List. */
export async function seedOrders(fixture: CliFixture): Promise<void> {
    await fixture.file('orders/collection.yaml', 'name: Orders\norder: [create, list]\n');
    await fixture.request('orders/create', {
        name: 'Create',
        method: 'POST',
        url: '{{baseUrl}}/echo?step=create',
    });
    await fixture.request('orders/list', { name: 'List', url: '{{baseUrl}}/echo?step=list' });
}

/** The scripts of a request that runs `source` once its answer is in. */
export function onResponse(source: string): Partial<RequestItem> {
    return { scripts: { onResponse: { source } } };
}
