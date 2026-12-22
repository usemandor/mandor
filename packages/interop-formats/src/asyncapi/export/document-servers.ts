import { type InteropServer, writtenServerVariables } from '@mandor/interop-core';

/** The scheme, which may be a variable, and the person of an address are no part of its host. */
const ADDRESS =
    /^(?:(?:[a-z][a-z0-9+.-]*|\{[^{}]+\}):\/\/)?(?:[^/?#@]*@)?(?<host>[^/?#]*)(?<pathname>[^?#]*)/iu;

type Place = { host: string; pathname?: string };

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

function serverOf(server: InteropServer): Record<string, unknown> {
    const place = placeOf(server.url);

    return {
        ...place,
        protocol: server.protocol,
        ...(server.description === undefined ? {} : { description: server.description }),
        ...writtenServerVariables(variablesIn(place, server.variables)),
        ...(server.security.length === 0 ? {} : { security: securityOf(server.security) }),
        ...server.extras,
    };
}

function placeOf(url: string): Place {
    const { host = '', pathname = '' } = ADDRESS.exec(url)?.groups ?? {};

    if (host === '') {
        return { host: url };
    }

    return pathname === '' || pathname === '/' ? { host } : { host, pathname };
}

/** Only what the host and the path name: the document has no query to use the others in. */
function variablesIn(
    { host, pathname = '' }: Place,
    variables: InteropServer['variables'],
): InteropServer['variables'] {
    return Object.fromEntries(
        Object.entries(variables).filter(([name]) => `${host}${pathname}`.includes(`{${name}}`)),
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
