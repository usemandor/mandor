import type { DialNetwork } from '../network/network-for.js';
import type { SocketOpenRequest } from './socket-requests.js';

/** The proxy and the certificates beside the open, each only when the settings name one. */
export function networkFieldsOf(network: DialNetwork): Pick<SocketOpenRequest, 'proxy' | 'tls'> {
    const proxy = network.proxy === undefined ? {} : { proxy: network.proxy };
    const tls = Object.keys(network.tls).length === 0 ? {} : { tls: network.tls };

    return { ...proxy, ...tls };
}
