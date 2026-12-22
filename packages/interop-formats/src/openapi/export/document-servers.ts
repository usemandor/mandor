import { type InteropServer, writtenServerVariables } from '@mandor/interop-core';

/**
 * The servers the document offers: the address, the name the workspace gave as its description,
 * and the variables the url takes, each with the default it answers with.
 */
export function serversOfDocument(servers: readonly InteropServer[]): unknown[] {
    return servers.map((server) => ({
        url: server.url,
        description: server.name,
        ...writtenServerVariables(server.variables),
    }));
}
