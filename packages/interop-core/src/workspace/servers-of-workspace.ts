import type { Connection } from '@mandor/schema';

import { firstNameThat } from '../import/named-apart.js';
import type { InteropServer } from '../ir/interop-document.js';
import { requestServersOf } from './request-servers.js';
import type { PlacedRequest } from './requests-of-workspace.js';
import { serverOfConnection } from './servers-of-connections.js';
import type { WorkspaceData } from './workspace-data.js';

/**
 * The servers a document of the workspace offers: its connections, and, when requests speak HTTP,
 * the servers of the address its requests are mostly written on. An address a connection already
 * says is said once.
 */
export function serversOfWorkspace(
    workspace: WorkspaceData,
    requests: readonly PlacedRequest[],
    securityOf: (connection: Connection) => string[] = () => [],
): InteropServer[] {
    const connections = serversOfConnections(workspace, securityOf);

    if (requests.length === 0) {
        return connections;
    }

    const said = new Set(connections.map((server) => withoutSlash(server.url)));
    const names = new Set(connections.map((server) => server.name));
    const http = requestServersOf(workspace, requests)
        .root.filter(
            (server) =>
                Object.keys(server.variables).length > 0 || !said.has(withoutSlash(server.url)),
        )
        .map((server) => {
            const name = firstNameThat(server.name, (each) => !names.has(each));

            names.add(name);

            return { ...server, name };
        });

    return [...connections, ...http];
}

/** The connections, each with the variables of the environment it names and its schemes. */
function serversOfConnections(
    { connections, environments, connectionEnvironments = environments }: WorkspaceData,
    securityOf: (connection: Connection) => string[],
): InteropServer[] {
    const variables = new Map(connectionEnvironments.map((each) => [each.id, each.variables]));

    return connections.map((connection) =>
        serverOfConnection(
            connection,
            variables.get(connection.environmentId ?? '') ?? [],
            securityOf(connection),
        ),
    );
}

function withoutSlash(url: string): string {
    return url.replace(/\/+$/u, '');
}
