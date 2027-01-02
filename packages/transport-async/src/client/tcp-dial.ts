import { once } from 'node:events';
import type { Agent } from 'node:http';
import { connect as connectPlain, isIP, type Socket } from 'node:net';
import { addAbortSignal } from 'node:stream';
import { connect as connectSecure } from 'node:tls';
import { domainToASCII } from 'node:url';

import { decodedUrlPart } from '../url/decoded-url-part.js';
import { tlsOptionsOf } from './client-network.js';
import type { WsClientOptions } from './dial-options-of.js';
import { loopbackLookup } from './loopback-lookup.js';
import { proxyAgentOf } from './proxy-agent-of.js';
import { tunnelSocket, type TunnelTarget } from './tunnel-socket.js';

/** What the scheme of an address says of the socket it is dialled on. */
export type TcpScheme = {
    /** The port when the address writes none. */
    port: number;
    secure: boolean;
    /** The protocols offered in the handshake, for a server that tells them apart by it. */
    alpn?: readonly string[] | undefined;
};

/**
 * The host as the network takes it: without the brackets of an IPv6 address, and a name past
 * ASCII as DNS and a certificate spell it, which a URL does only for the schemes of the web.
 */
export function hostOf(url: URL): string {
    const host = decodedUrlPart(url.hostname).replace(/^\[|\]$/gu, '');

    return isIP(host) === 0 ? domainToASCII(host) || host : host;
}

/** What a handshake says of itself: the name asked for and the protocols offered. */
export function handshakeNames(
    host: string,
    alpn: readonly string[] | undefined,
): Pick<TunnelTarget, 'ALPNProtocols' | 'servername'> {
    return {
        // A name tells a shared address which certificate to show; an IP address is no name.
        ...(isIP(host) === 0 ? { servername: host } : {}),
        ...(alpn === undefined || alpn.length === 0 ? {} : { ALPNProtocols: [...alpn] }),
    };
}

function targetOf(url: URL, scheme: TcpScheme, options: WsClientOptions): TunnelTarget {
    const host = hostOf(url);

    return {
        ...tlsOptionsOf(options.tls),
        ...handshakeNames(host, scheme.alpn),
        rejectUnauthorized: options.verifyCertificate !== false,
        host,
        port: Number(url.port === '' ? scheme.port : url.port),
        secureEndpoint: scheme.secure,
    };
}

/** Takes a socket in: cut by the signal of its attempt, and never raising with no one to hear. */
function adopter(signal: AbortSignal): (socket: Socket) => void {
    return (socket) => {
        socket.on('error', () => undefined);
        addAbortSignal(signal, socket);
    };
}

async function straight(target: TunnelTarget, signal: AbortSignal): Promise<Socket> {
    const { host, port, secureEndpoint } = target;
    const socket = secureEndpoint
        ? connectSecure({ ...target, lookup: loopbackLookup })
        : connectPlain({ host, port, lookup: loopbackLookup });

    adopter(signal)(socket);
    await once(socket, secureEndpoint ? 'secureConnect' : 'connect');

    return socket;
}

async function tunnelled(agent: Agent, target: TunnelTarget, signal: AbortSignal): Promise<Socket> {
    const socket = await tunnelSocket(agent, target, adopter(signal));

    // The attempt may have been given up while the proxy was answering: nobody else holds this.
    signal.throwIfAborted();

    return socket;
}

/**
 * Opens the bare socket of an address, TLS or not, straight or through the proxy. What cannot be
 * dialled at all is thrown; the rest rejects, a dial that was given up included.
 */
export function dialTcp(
    url: URL,
    scheme: TcpScheme,
    options: WsClientOptions,
    signal: AbortSignal,
): Promise<Socket> {
    const agent = proxyAgentOf(options.proxy, signal);
    const target = targetOf(url, scheme, options);

    return agent === undefined ? straight(target, signal) : tunnelled(agent, target, signal);
}
