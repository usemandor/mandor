import { firstNameThat } from '../import/named-apart.js';
import type { InteropServer } from '../ir/interop-document.js';
import { requestServersOf } from './request-servers.js';
import type { PlacedRequest } from './requests-of-workspace.js';
import { type ConnectionServer, connectionServersOf } from './servers-of-connections.js';
import type { WorkspaceData } from './workspace-data.js';

/**
 * The servers a document of the workspace offers: its connections, and, when requests speak HTTP,
 * the servers of the address its requests are mostly written on. An address a connection already
 * says is said once.
 */
export function serversOfWorkspace(
    workspace: WorkspaceData,
    requests: readonly PlacedRequest[],
    offered: readonly ConnectionServer[] = connectionServersOf(workspace),
): InteropServer[] {
    const connections = offered.map(({ server }) => server);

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

function withoutSlash(url: string): string {
    return url.replace(/\/+$/u, '');
}
