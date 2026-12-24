import { type CollectionItem, parseHttpSend } from '@mandor/schema';

import type { InteropServer } from '../ir/interop-document.js';
import { urlProtocolOf } from '../ir/url-protocol.js';
import { serverOfConnection } from './servers-of-connections.js';
import { serversOfEnvironments } from './servers-of-environments.js';
import type { WorkspaceData } from './workspace-data.js';

/** The scheme and the host of an address written out in full: what a server of a document is. */
const ORIGIN = /^[a-z][a-z0-9+.-]*:\/\/[^/?#]+/iu;

/**
 * The servers a document of the workspace offers: its connections, and, when requests speak HTTP,
 * its environments. When no environment says a server, the addresses the requests write out in
 * full say it instead: a collection imported on its own carries the address of the document's
 * first server in each request, and a document with no server at all would come back in with
 * routes and no host. An environment that says one keeps the word, as it always did: its server
 * is the first one a document lists, and the one a collection imported from it sends to.
 */
export function serversOfWorkspace(
    workspace: WorkspaceData,
    requests: readonly CollectionItem[],
): InteropServer[] {
    const connections = serversOfConnections(workspace);

    if (requests.length === 0) {
        return connections;
    }

    const environments = serversOfEnvironments(workspace.environments);

    if (environments.length > 0) {
        return [...connections, ...environments];
    }

    return [
        ...connections,
        ...serversOfLiteralUrls(
            requests.map((request) => parseHttpSend(request).url),
            connections,
        ),
    ];
}

/** The connections, each with the variables of the environment it names. */
function serversOfConnections({
    connections,
    environments,
    connectionEnvironments = environments,
}: WorkspaceData): InteropServer[] {
    const variables = new Map(connectionEnvironments.map((each) => [each.id, each.variables]));

    return connections.map((connection) =>
        serverOfConnection(connection, variables.get(connection.environmentId ?? '') ?? []),
    );
}

/**
 * The servers the requests say by writing their address out in full, as a request pasted from
 * curl or imported from a collection does: each scheme and host once, in the order the requests
 * come. The path of an operation drops the scheme and the host, so without these the document
 * would not say where it is sent. An address an environment writes (`{{baseUrl}}/pets`, or a host
 * with a `{{var}}` in it) is the environment's to say, and one a server of `taken` already says is
 * said once.
 */
export function serversOfLiteralUrls(
    urls: readonly string[],
    taken: readonly InteropServer[],
): InteropServer[] {
    const said = new Set(taken.map((server) => withoutSlash(server.url)));
    const names = new Set(taken.map((server) => server.name));
    const servers: InteropServer[] = [];

    for (const url of urls) {
        const origin = ORIGIN.exec(url)?.[0];

        if (origin === undefined || origin.includes('{{') || said.has(origin)) {
            continue;
        }

        said.add(origin);

        const name = freeName(hostOf(origin), names);

        names.add(name);
        servers.push({
            name,
            url: origin,
            protocol: urlProtocolOf(origin),
            security: [],
            variables: {},
            extras: {},
        });
    }

    return servers;
}

function withoutSlash(url: string): string {
    return url.replace(/\/+$/u, '');
}

function hostOf(origin: string): string {
    return origin.slice(origin.indexOf('://') + 3);
}

function freeName(name: string, names: ReadonlySet<string>): string {
    let count = 1;
    let candidate = name;

    while (names.has(candidate)) {
        count += 1;
        candidate = `${name} ${String(count)}`;
    }

    return candidate;
}
