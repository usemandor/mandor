import dns from 'node:dns';

/** `localhost` and every name under it are this machine (RFC 6761 §6.3), dot at the end or not. */
const LOCAL_NAME = /(?:^|\.)localhost\.?$/i;

/** Where this machine is, in the order the dialling tries it: a server on one family alone answers. */
const LOOPBACK: readonly dns.LookupAddress[] = [
    { address: '::1', family: 6 },
    { address: '127.0.0.1', family: 4 },
];

type Resolved = (error: NodeJS.ErrnoException | null, addresses: dns.LookupAddress[]) => void;

/**
 * The addresses of a name. A name of this machine is asked of no resolver: Windows knows none
 * under `.localhost`, where browsers and curl reach them all.
 */
export function resolveName(hostname: string, done: Resolved): void {
    if (LOCAL_NAME.test(hostname)) {
        done(null, [...LOOPBACK]);

        return;
    }

    dns.lookup(hostname, { all: true, order: 'verbatim' }, done);
}
