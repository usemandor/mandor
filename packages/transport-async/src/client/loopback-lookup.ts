import dns from 'node:dns';
import type { LookupFunction } from 'node:net';

/** `localhost` and every name under it are this machine (RFC 6761 §6.3), dot at the end or not. */
const LOCAL_NAME = /(?:^|\.)localhost\.?$/i;

/** Where this machine is, in the order the dialling tries it: a server on one family alone answers. */
const LOOPBACK: readonly dns.LookupAddress[] = [
    { address: '::1', family: 6 },
    { address: '127.0.0.1', family: 4 },
];

/**
 * The lookup a socket dials with when no proxy resolves the name for it. A name of this machine
 * is asked of no resolver: Windows knows none under `.localhost`, where browsers reach them all.
 */
export const loopbackLookup: LookupFunction = (hostname, options, callback) => {
    if (!LOCAL_NAME.test(hostname)) {
        dns.lookup(hostname, options, callback);

        return;
    }

    if (options.all === true) {
        callback(null, [...LOOPBACK]);

        return;
    }

    callback(null, '127.0.0.1', 4);
};
