import { type InteropServer, writtenServerVariables } from '@mandor/interop-core';

import { ADDRESS_BESIDE, addressBeside, type AddressParts } from '../document/address-beside.js';

/** The person and the query of an address are no part of its place. The scheme may be a variable. */
const ADDRESS =
    /^(?:(?<scheme>[a-z][a-z0-9+.-]*|\{[^{}]+\}):\/\/)?(?:[^/?#@]*@)?(?<host>[^/?#]*)(?<pathname>[^?#]*)/iu;

/**
 * The servers of the document, from the connections the workspace holds. The format wants the
 * endpoint split: the host, and the path that hangs off it. Both are taken as they are written,
 * never through the url reader of the runtime: it encodes the braces of a variable in the path,
 * lowers the ones in the host and drops a port that is the default of its scheme.
 */
export function serversOfDocument(
    servers: readonly InteropServer[],
): Record<string, Record<string, unknown>> {
    const written: Record<string, Record<string, unknown>> = {};

    for (const server of servers) {
        written[server.name] = serverOf(server);
    }

    return written;
}

/**
 * The pointers to the servers of one channel; a channel offered on all of them says none. Two
 * connections that read the same as servers are pointed at once: the format refuses a list that
 * repeats one.
 */
export function channelServersOf(
    names: readonly string[] | undefined,
    written: Record<string, Record<string, unknown>>,
): Record<string, unknown> {
    if (names === undefined) {
        return {};
    }

    const distinct = new Map(names.map((name) => [JSON.stringify(written[name]), name]));

    return {
        servers: [...distinct.values()].map((name) => ({ $ref: `#/servers/${pointerOf(name)}` })),
    };
}

function serverOf(server: InteropServer): Record<string, unknown> {
    const { host, pathname, scheme } = partsOf(server.url);
    const beside = addressBeside({ host, pathname, scheme }, server.protocol);

    return {
        host,
        ...(pathname === '' ? {} : { pathname }),
        protocol: server.protocol,
        ...(beside === undefined ? {} : { [ADDRESS_BESIDE]: beside }),
        ...(server.description === undefined ? {} : { description: server.description }),
        ...writtenServerVariables(variablesIn(beside ?? `${host}${pathname}`, server.variables)),
        ...(server.security.length === 0 ? {} : { security: securityOf(server.security) }),
        ...server.extras,
    };
}

function partsOf(url: string): AddressParts {
    const { host = '', pathname = '', scheme } = ADDRESS.exec(url)?.groups ?? {};

    return host === ''
        ? { host: url, pathname: '' }
        : { host, pathname: pathname.replace(/^\/$/u, ''), scheme };
}

/** Only what the address names here: the document has no query to use the others in. */
function variablesIn(
    address: string,
    variables: InteropServer['variables'],
): InteropServer['variables'] {
    return Object.fromEntries(
        Object.entries(variables).filter(([name]) => address.includes(`{${name}}`)),
    );
}

/** In 3.x a security entry is the scheme itself, pointed at — not the named map 2.x used. */
function securityOf(names: readonly string[]): Record<string, unknown>[] {
    return names.map((name) => ({ $ref: `#/components/securitySchemes/${pointerOf(name)}` }));
}

/** A JSON pointer says a name with `/` as `~1` and a name with `~` as `~0`. */
function pointerOf(name: string): string {
    return name.replace(/~/gu, '~0').replace(/\//gu, '~1');
}
