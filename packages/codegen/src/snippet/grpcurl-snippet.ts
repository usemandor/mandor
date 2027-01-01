import { QUOTE_OF_SHELL } from './curl-quote.js';
import type { SnippetBody, SnippetRequest, SnippetSettings } from './snippet-request.js';

/** The scheme of the address, which grpcurl says with a flag, and what follows it. */
const SCHEME = /^(grpcs|https|grpc|http):\/\/(.*?)\/*$/iu;
const SECURE = new Set(['grpcs', 'https']);
/** A port closes the address: a bare IPv6 host ends in a bracket and has none. */
const PORT = /(?::\d+)(?:\/|$)/u;

type Server = { secure: boolean; address: string };

/** grpcurl takes `host:port`, with the port the scheme implies when the address has none. */
function serverOf(url: string): Server {
    const [, scheme = 'grpc', rest = url] = SCHEME.exec(url) ?? [];
    const secure = SECURE.has(scheme.toLowerCase());
    const address = PORT.test(rest) ? rest : `${rest}:${secure ? '443' : '80'}`;

    return { secure, address };
}

function switchOf(flag: string, on: boolean | undefined): string[] {
    return on === true ? [flag] : [];
}

function valueOf(flag: string, value: string | undefined): string[] {
    return value === undefined || value === '' ? [] : [`${flag} ${QUOTE_OF_SHELL.bash(value)}`];
}

/** grpcurl counts in seconds, fractions included. */
function secondsOf(flag: string, milliseconds: number | undefined): string[] {
    return milliseconds === undefined ? [] : [`${flag} ${String(milliseconds / 1000)}`];
}

function callFlags(call: SnippetRequest['call']): string[] {
    return [
        ...valueOf('-authority', call?.authority),
        ...secondsOf('-max-time', call?.deadlineMs),
        ...secondsOf('-connect-timeout', call?.connectTimeoutMs),
        ...secondsOf('-keepalive-time', call?.keepaliveMs),
        ...switchOf('-emit-defaults', call?.includeDefaults),
    ];
}

/** The message of a call is always a text; nothing else has one to write. */
function textOf(body: SnippetBody): string | undefined {
    if (body.type !== 'text') {
        return undefined;
    }

    return body.text;
}

/**
 * A gRPC call as grpcurl. The server is asked what its messages are through reflection, as the
 * command names no file of this computer.
 */
export function grpcurlSnippetOf(request: SnippetRequest, settings: SnippetSettings): string {
    const { secure, address } = serverOf(request.url);
    const { body, call, headers } = request;
    const words = [address, call?.method ?? ''].filter((word) => word !== '');

    return [
        'grpcurl',
        ...switchOf('-plaintext', !secure),
        ...switchOf('-insecure', secure && settings.validateTls === false),
        ...callFlags(call),
        ...headers.flatMap(([name, value]) => valueOf('-H', `${name}: ${value}`)),
        ...valueOf('-d', textOf(body)),
        words.map(QUOTE_OF_SHELL.bash).join(' '),
    ].join(' \\\n  ');
}
