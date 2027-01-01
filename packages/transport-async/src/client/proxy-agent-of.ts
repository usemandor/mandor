import type { Agent } from 'node:http';

import { HttpsProxyAgent } from 'https-proxy-agent';
import { SocksProxyAgent } from 'socks-proxy-agent';

import type { ClientProxy } from './client-network.js';
import { ProxyDialError } from './proxy-dial-error.js';
import { tellingProxyFailures } from './telling-proxy-failures.js';

type AgentFactory = (url: string, signal: AbortSignal | undefined) => Agent;

/**
 * The agent each proxy scheme tunnels with, keyed by the scheme of its url. An HTTP tunnel ends
 * with the signal of its attempt: it waits on the proxy with no clock of its own. A SOCKS one has
 * its own.
 */
const AGENTS: Record<string, AgentFactory> = {
    'http:': (url, signal) => new HttpsProxyAgent(url, { signal }),
    'https:': (url, signal) => new HttpsProxyAgent(url, { signal }),
    'socks:': (url) => new SocksProxyAgent(url),
    'socks4:': (url) => new SocksProxyAgent(url),
    'socks4a:': (url) => new SocksProxyAgent(url),
    'socks5:': (url) => new SocksProxyAgent(url),
    'socks5h:': (url) => new SocksProxyAgent(url),
};

/** The user and password of a proxy address, wherever it is written: never shown. */
const CREDENTIALS = /^([a-z][\w+.-]*:\/\/)?.*@/iu;

/** The address of a proxy, parsed; one that names no host fails by its own name. */
function proxyUrlOf(written: string): URL {
    const url = URL.canParse(written) ? new URL(written) : undefined;

    if (url === undefined || url.hostname === '') {
        const shown = written.replace(CREDENTIALS, '$1');

        throw new ProxyDialError('proxy-url', `the proxy URL is not valid: ${shown}`);
    }

    return url;
}

/**
 * The agent a socket dials through, or none when it goes direct. A scheme no agent speaks is
 * refused instead of dialled direct: a network that demanded a proxy would be skipped in
 * silence.
 */
export function proxyAgentOf(
    proxy: ClientProxy | undefined,
    signal?: AbortSignal,
): Agent | undefined {
    if (proxy === undefined) {
        return undefined;
    }

    const url = proxyUrlOf(proxy.url);
    const factory = AGENTS[url.protocol];

    if (factory === undefined) {
        throw new ProxyDialError('proxy-url', `the proxy ${url.protocol} is not supported`);
    }

    return tellingProxyFailures(factory(proxy.url, signal), url);
}
