import type { Agent, ClientRequest } from 'node:http';
import type { Duplex } from 'node:stream';

import { fieldOf } from './error-chain.js';
import { proxyAnswerOf, type Replay } from './proxy-answer.js';
import { ProxyDialError } from './proxy-dial-error.js';

/** How an agent of a proxy opens the socket of a request. */
type Connect = (request: ClientRequest, options: unknown) => Promise<Duplex>;

const DEFAULT_PORTS: Record<string, string> = { 'http:': '80', 'https:': '443' };

/** The status of a tunnel, and what the agent left to play its refusal with. */
type Answered = { status: number; replays: readonly Replay[] };

/** What is behind a failure of the proxy: what was raised, or what it answered. */
type Said = { cause?: unknown; answer?: string | undefined };

/** The port of every SOCKS scheme that does not write one. */
const SOCKS_PORT = '1080';

/** What the SOCKS client says of a proxy that wants to know who is asking, or did not take it. */
const ASKS_WHO =
    /Socks5 Authentication failed|no accepted authentication type|unknown authentication type/u;

/** The proxy as a failure names it, and whether it was told who is asking. */
type Proxy = { address: string; host: string; named: boolean };

function proxyOf({ hostname, port, protocol, username }: URL): Proxy {
    const written = port === '' ? (DEFAULT_PORTS[protocol] ?? SOCKS_PORT) : port;

    return {
        address: `${hostname}:${written}`,
        host: hostname.replace(/^\[|\]$/gu, ''),
        named: username !== '',
    };
}

function askedWho({ address, named }: Proxy, words: string, said: Said): ProxyDialError {
    const reason = named ? 'proxy-refused' : 'proxy-auth';
    const detail = `proxy ${address}: ${words}`;

    return new ProxyDialError(reason, detail, { cause: said.cause }, said.answer);
}

function failed({ address }: Proxy, words: string, said: Said): ProxyDialError {
    const detail = `proxy ${address}: ${words}`;

    return new ProxyDialError('proxy-failed', detail, { cause: said.cause }, said.answer);
}

/**
 * Whether a connect failed for a reason that is not the proxy's: the attempt was given up, or the
 * name that did not resolve here is the server's, which a SOCKS 4 or `socks5:` dial looks up.
 */
function beyondProxy(error: unknown, { host }: Proxy): boolean {
    const name = fieldOf(error, 'hostname');
    const gaveUp = fieldOf(error, 'name') === 'AbortError';

    return gaveUp || (typeof name === 'string' && name !== host);
}

/** What a failed connect is told as: the proxy's when it is to blame, else as it came. */
function dialErrorOf(error: unknown, proxy: Proxy): unknown {
    if (beyondProxy(error, proxy)) {
        return error;
    }

    // The agents of both kinds of proxy reject with an `Error`.
    const words = (error as Error).message;

    const said = { cause: error };

    return ASKS_WHO.test(words) ? askedWho(proxy, words, said) : failed(proxy, words, said);
}

/**
 * The same agent, with what its proxy stops told apart from what the server does. An HTTP proxy
 * that turns a tunnel down hands its answer to the request as if the server had given it, so the
 * status is heard before the socket is given over.
 */
export function tellingProxyFailures(agent: Agent, url: URL): Agent {
    const connect = (Reflect.get(agent, 'connect') as Connect).bind(agent);
    const proxy = proxyOf(url);

    Reflect.set(agent, 'connect', async (request: ClientRequest, options: unknown) => {
        const before = new Set(request.listeners('socket'));
        let status = 200;

        request.once('proxyConnect', (answer: { statusCode: number }) => {
            status = answer.statusCode;
        });

        const socket = await connect(request, options).catch((error: unknown) => {
            throw dialErrorOf(error, proxy) as Error;
        });

        const replays = request.listeners('socket').filter((heard) => !before.has(heard));

        refuseAnswer(socket, { status, replays }, proxy);

        return socket;
    });

    return agent;
}

/** Ends a tunnel the proxy did not open, and says why. */
function refuseAnswer(socket: Duplex, { status, replays }: Answered, proxy: Proxy): void {
    const words = `the proxy answered ${String(status)}`;

    if (status === 200) {
        return;
    }

    const answer = proxyAnswerOf(replays);

    socket.destroy();

    throw status === 407 ? askedWho(proxy, words, { answer }) : failed(proxy, words, { answer });
}
