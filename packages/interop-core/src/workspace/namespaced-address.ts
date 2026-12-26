// The transport dials the same way and may import no other package, nor be imported by this one.
// jscpd:ignore-start
/** The scheme and the authority an address begins with: a host may be named like a namespace. */
const ORIGIN = /^[^:/?#]+:\/\/[^/?#]*/u;

/**
 * The address that joins a Socket.IO namespace, as the client dials it: the namespace rides the
 * path, ahead of the query. A path that already ends in it keeps it once; none, or `/`, is the
 * root one.
 */
export function namespacedAddress(url: string, namespace: string | undefined): string {
    if (namespace === undefined || namespace === '/') {
        return url;
    }

    const end = url.search(/[?#]|$/u);
    const address = url.slice(0, end).replace(/\/+$/u, '');
    const named = address.replace(ORIGIN, '').endsWith(namespace);

    return `${address}${named ? '' : namespace}${url.slice(end)}`;
}
// jscpd:ignore-end
