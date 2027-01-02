import { EventEmitter, once } from 'node:events';
import type { Agent } from 'node:http';
import type { Socket } from 'node:net';

import type { NodeTlsOptions } from './client-network.js';

/** Where a tunnel goes, and what it shakes hands with when the far end is secure. */
export type TunnelTarget = NodeTlsOptions & {
    rejectUnauthorized?: boolean | undefined;
    servername?: string;
    ALPNProtocols?: string[];
    host: string;
    port: number;
    secureEndpoint: boolean;
};

/** How an agent of a proxy opens the socket of a request. */
type AgentConnect = (request: EventEmitter, options: object) => Promise<Socket>;

/**
 * The socket to a server through the agent of a proxy, for what dials a socket of its own: the
 * agent a websocket tunnels with, so the schemes it speaks and what is said of a proxy that
 * stops the dial are the same. `adopt` takes the socket before its handshake ends, so a cancel
 * cuts it; the socket is answered once usable.
 */
export async function tunnelSocket(
    agent: Agent,
    target: TunnelTarget,
    adopt: (socket: Socket) => void,
): Promise<Socket> {
    const connect = (Reflect.get(agent, 'connect') as AgentConnect).bind(agent);
    const asked = Object.assign(new EventEmitter(), { destroy: () => undefined });
    const socket = await connect(asked, target);

    adopt(socket);

    if (target.secureEndpoint) {
        await once(socket, 'secureConnect');
    }

    return socket;
}
