import { once } from 'node:events';
import { connect as connectPlain, isIP, type Socket } from 'node:net';
import { addAbortSignal } from 'node:stream';
import { connect as connectSecure } from 'node:tls';

import { tlsOptionsOf } from '../client/client-network.js';
import type { WsClientOptions } from '../client/dial-options-of.js';
import { loopbackLookup } from '../client/loopback-lookup.js';
import { proxyAgentOf } from '../client/proxy-agent-of.js';
import { tunnelSocket, type TunnelTarget } from '../client/tunnel-socket.js';

/** The port of each scheme when the address writes none. */
const PORTS: Record<string, number> = { 'stomp:': 61613, 'stomps:': 61614 };

function targetOf(url: URL, options: WsClientOptions): TunnelTarget {
    const host = decodeURIComponent(url.hostname).replace(/^\[|\]$/gu, '');

    return {
        ...tlsOptionsOf(options.tls),
        ...(options.verifyCertificate === false ? { rejectUnauthorized: false } : {}),
        host,
        port: Number(url.port === '' ? PORTS[url.protocol] : url.port),
        secureEndpoint: url.protocol === 'stomps:',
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
    const { host, secureEndpoint } = target;
    const socket = secureEndpoint
        ? connectSecure({
              ...target,
              lookup: loopbackLookup,
              // A server name is asked for by name only: an address has none to send.
              ...(isIP(host) === 0 ? { servername: host } : {}),
          })
        : connectPlain({ host, port: target.port, lookup: loopbackLookup });

    adopter(signal)(socket);
    await once(socket, secureEndpoint ? 'secureConnect' : 'connect');

    return socket;
}

/**
 * Opens the socket of a `stomp:` or `stomps:` address, straight or through the proxy. What cannot
 * be dialled at all is thrown; the rest rejects.
 */
export function dialTcp(url: URL, options: WsClientOptions, signal: AbortSignal): Promise<Socket> {
    const agent = proxyAgentOf(options.proxy, signal);
    const target = targetOf(url, options);

    return agent === undefined
        ? straight(target, signal)
        : tunnelSocket(agent, target, adopter(signal));
}
