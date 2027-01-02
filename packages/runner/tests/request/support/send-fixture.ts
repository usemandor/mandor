import { mkdtemp, rm } from 'node:fs/promises';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { RequestScriptOutput, RequestSendRequest } from '@mandor/ipc';
import {
    createEnvironment,
    createRequestItem,
    graphqlRequestItemSchema,
    type GraphqlRequestItem,
    type RequestItem,
    type SendableItem,
    type Variable,
} from '@mandor/schema';
import { createWorkspace, writeRepoTree, writeEnvironment } from '@mandor/store-fs';
import {
    assertUsableTls,
    cutResponseOf,
    headersOnWire,
    sendReasonOf,
    sendRequest,
    tlsOptionsOf,
    withCookieHeader,
} from '@mandor/transport-sync';

import { memoryTokenStore } from '../../../src/auth/oauth/token-store.js';
import type { CookieJars } from '../../../src/cookies/cookie-jars.js';
import { memoryCookieJars } from '../../../src/cookies/memory-cookie-jars.js';
import type { NetworkFor } from '../../../src/network/network-for.js';
import type { SendScripts } from '../../../src/request/request-scripts.js';
import { responsesInFlight } from '../../../src/request/responses-in-flight.js';
import type { SentRequest } from '../../../src/request/send-event.js';
import { sendItem, type SendItemDeps } from '../../../src/request/send-item.js';
import type { SyncTransport } from '../../../src/request/sync-transport.js';
import { createScriptVariables } from '../../../src/script/script-variables.js';
import { forgetSessionSecrets } from '../../../src/secret/session-secrets.js';

export const SECRET = 'tok_sync_secret_value';
export const BIG = Buffer.alloc(1_500_000, 97);

/** The transport Request hands runner: the real one, against the local server. */
export const TRANSPORT: SyncTransport = {
    sendRequest,
    withCookieHeader,
    headersOnWire,
    sendReasonOf,
    cutResponseOf,
    assertUsableTls,
    tlsOptionsOf,
};

/** What a send carries beside the request: the id a cancel names, and whether scripts run. */
type SendOptions = Partial<Pick<RequestSendRequest, 'sendId' | 'skipScripts'>>;

type Received = {
    method: string;
    url: string;
    headers: IncomingMessage['headers'];
    body: string;
};

/** Answers a request the fixture's own routes do not: true when it did. */
export type Route = (request: IncomingMessage, response: ServerResponse, body: string) => boolean;

/** What a test adds to the fixture: routes, variables, jars and a network of its own. */
type FixtureOptions = {
    route?: Route;
    variables?: Variable[];
    cookieJars?: CookieJars;
    /** How every url reaches the network; straight to it when absent. */
    network?: Awaited<ReturnType<NetworkFor>>;
};

/** A local server, a repo with an environment pointing at it, and the sends made against it. */
export type SendFixture = {
    root: string;
    origin: string;
    received: Received[];
    /** The sends in flight by id, each with the controller a cancel aborts. */
    inflight: Map<string, AbortController>;
    /** What left on each send, as the history is told. */
    sends: (SentRequest | undefined)[];
    proxied: string[];
    /** What main wrote down while sending: the log of the app. */
    lines: [string, string][];
    /** What the window was told the scripts of each phase said. */
    told: RequestScriptOutput[];
    /** Runs `watch` inside the watcher of every send from now on, before it answers. */
    whileWatched: (watch: () => Promise<void>) => void;
    send: (request: Partial<RequestItem>, options?: SendOptions) => ReturnType<typeof sendItem>;
    /** Sends a GraphQL request of the collection, in the same environment. */
    sendGraphql: (
        request: Partial<GraphqlRequestItem>,
        options?: SendOptions,
    ) => ReturnType<typeof sendItem>;
    /** Sends any item of the collection as it is, in the same environment. */
    sendSaved: (item: SendableItem, options?: SendOptions) => ReturnType<typeof sendItem>;
    stop: () => Promise<void>;
};

/** The head and part of the body, and then the server is gone. */
function answerPartly(url: string, response: ServerResponse): void {
    const big = url === '/partial-big';
    const announced = (big ? BIG.byteLength : 0) + 100;

    response.writeHead(200, { 'content-type': 'text/plain', 'content-length': String(announced) });
    response.write(big ? BIG : `${SECRET} then`, () => response.destroy());
}

function answer(request: IncomingMessage, response: ServerResponse, body: string): void {
    if (request.url === '/big') {
        response.writeHead(200, { 'content-type': 'application/octet-stream' });
        response.end(BIG);
    } else if (request.url === '/binary') {
        response.writeHead(200, { 'content-type': 'application/octet-stream' });
        response.end(Buffer.from([0xff, 0xfe, 0x00, 0x80]));
    } else if (request.url === '/login') {
        response.writeHead(302, { location: '/echo', 'set-cookie': 'sid=abc; Path=/' });
        response.end();
    } else if (request.url === '/digest' && request.headers.authorization === undefined) {
        response.writeHead(401, { 'www-authenticate': 'Digest realm="r", nonce="n", qop="auth"' });
        response.end();
    } else if (request.url === '/redirect') {
        response.writeHead(302, { location: '/echo' });
        response.end();
    } else if (request.url?.startsWith('/partial') === true) {
        answerPartly(request.url, response);
    } else if (request.url !== '/slow') {
        // `/slow` never answers: the test ends it.
        response.writeHead(200, { 'content-type': 'application/json' });
        response.end(JSON.stringify({ method: request.method, headers: request.headers, body }));
    }
}

/** The scripts a send runs with: by default, none is approved and no worker ever starts. */
type FixtureScripts = Pick<SendScripts, 'scripts' | 'scriptVariables'>;

function noScripts(): FixtureScripts {
    return {
        scripts: {
            startChain: () => {
                throw new Error('no script is approved, so no chain starts');
            },
            approvals: { isApproved: () => Promise.resolve(false) },
            scriptsSwitch: { enabled: () => true },
        },
        scriptVariables: createScriptVariables(),
    };
}

/** A request of the collection, sent in the environment that points at the local server. */
function inputOf(request: SendableItem, options: SendOptions): RequestSendRequest {
    return {
        sendId: options.sendId ?? crypto.randomUUID(),
        ...(options.skipScripts === undefined ? {} : { skipScripts: options.skipScripts }),
        workspaceId: 'payments',
        itemPath: 'orders/list',
        environmentId: 'local',
        request,
    };
}

export async function startSendFixture(
    scripts: FixtureScripts = noScripts(),
    options: FixtureOptions = {},
): Promise<SendFixture> {
    const root = await mkdtemp(join(tmpdir(), 'mandor-run-send-'));
    const received: Received[] = [];
    const inflight = new Map<string, AbortController>();
    const proxied: string[] = [];
    const server: Server = createServer((request, response) => {
        const chunks: Buffer[] = [];

        request.on('data', (chunk: Buffer) => chunks.push(chunk));
        request.on('end', () => {
            const body = Buffer.concat(chunks).toString('utf8');

            received.push({
                method: request.method ?? '',
                url: request.url ?? '',
                headers: request.headers,
                body,
            });

            if (options.route?.(request, response, body) !== true) {
                answer(request, response, body);
            }
        });
    });

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));

    const origin = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`;

    await writeRepoTree(root, 'Demo');
    await createWorkspace(root, { id: 'payments', name: 'Payments', kind: 'sync' });
    await writeEnvironment(
        root,
        'payments',
        createEnvironment({
            id: 'local',
            name: 'Local',
            variables: [
                { name: 'baseUrl', value: origin, enabled: true, secret: false },
                { name: 'token', value: '', enabled: true, secret: true },
                ...(options.variables ?? []),
            ],
        }),
    );

    const sends: (SentRequest | undefined)[] = [];
    const lines: [string, string][] = [];
    const told: RequestScriptOutput[] = [];
    let watch: () => Promise<void> = () => Promise.resolve();
    const deps: SendItemDeps = {
        transport: TRANSPORT,
        oauth: { store: memoryTokenStore() },
        cookieJars: options.cookieJars ?? memoryCookieJars(),
        afterSend: (event) => {
            sends.push(event.sent);

            return watch();
        },
        networkFor: (url: string) => {
            proxied.push(url);

            return Promise.resolve(options.network ?? { tls: {} });
        },
        ...scripts,
        inFlight: responsesInFlight(),
        tell: (output) => {
            told.push(output);
        },
        logger: {
            log: (level, message) => {
                lines.push([level, message]);
            },
        },
        warn: (message) => {
            lines.push(['warn', message]);
        },
    };
    const place = { root, repo: 'local', readSecret: () => Promise.resolve(SECRET) };
    const sendOf = async (item: SendableItem, options: SendOptions = {}) => {
        const input = inputOf(item, options);
        const controller = new AbortController();

        inflight.set(input.sendId, controller);

        try {
            return await sendItem(deps, place, input, controller.signal);
        } finally {
            inflight.delete(input.sendId);
        }
    };

    return {
        root,
        origin,
        received,
        inflight,
        sends,
        proxied,
        lines,
        told,
        sendSaved: sendOf,
        whileWatched: (next) => {
            watch = next;
        },
        send: (request, options) =>
            sendOf(
                { kind: 'request', ...createRequestItem({ name: 'Echo' }), ...request },
                options,
            ),
        sendGraphql: (request, options) =>
            sendOf(
                {
                    kind: 'graphql',
                    ...graphqlRequestItemSchema.parse({ name: 'Hero' }),
                    ...request,
                },
                options,
            ),
        stop: async () => {
            forgetSessionSecrets();
            server.closeAllConnections();
            await new Promise((resolve) => server.close(resolve));
            await rm(root, { recursive: true, maxRetries: 10, force: true });
        },
    };
}
