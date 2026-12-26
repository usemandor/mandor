import {
    CONNECTION_BESIDE,
    type ConnectionBeside,
    environmentResources,
    type ImportResource,
    type InteropDocument,
    type InteropServer,
    type InteropVariable,
    socketResources,
    variablesOf,
} from '@mandor/interop-core';
import { z } from 'zod';

import { connectionResourceOf } from './import-connection-resource.js';

const BESIDE = z.object({
    name: z.string().min(1),
    url: z.string(),
    environment: z.string().min(1).optional(),
    ownEnvironment: z.boolean().optional(),
    variables: z.record(z.string(), z.string().nullable()).optional(),
});

/** One connection as the document offers it: its first server, and what all of them say of it. */
type Offered = InteropServer & { beside: ConnectionBeside | undefined };

/** An environment a server of a connection says it takes values from. */
type Said = { name: string; variables: InteropVariable[] };

/**
 * The connections of a document and the environments they name. The servers Mandor wrote for one
 * connection, one per environment, come back as that one connection with its url as it was
 * written, and their values go to environments of their names; a secret comes by name alone.
 * Any other server is a connection of its own.
 */
export function connectionsOfServers(document: InteropDocument): ImportResource[] {
    const environments = environmentsOf(document);
    const routes = new Map(environments.map(({ name, route }) => [name, route]));
    const connections = socketResources(
        [{ sourceId: document.sourceId, sockets: offeredOf(document.servers) }],
        ({ beside, ...server }, sourceId, route) =>
            connectionResourceOf(server, {
                sourceId,
                route,
                security: document.security,
                beside,
                environmentId:
                    beside?.ownEnvironment === true
                        ? routes.get(beside.environment ?? '')
                        : undefined,
            }),
    );

    return [...environments, ...connections];
}

/** What a server says beside it of its connection; a shape nobody wrote says nothing. */
function besideOf({ extras }: InteropServer): ConnectionBeside | undefined {
    return BESIDE.safeParse(extras[CONNECTION_BESIDE]).data;
}

function offeredOf(servers: readonly InteropServer[]): Offered[] {
    const offered = new Map<unknown, Offered>();

    for (const server of servers) {
        const beside = besideOf(server);
        const key = beside?.name ?? server;

        if (!offered.has(key)) {
            offered.set(key, { ...server, name: beside?.name ?? server.name, beside });
        }
    }

    return [...offered.values()];
}

function environmentsOf(document: InteropDocument): ImportResource[] {
    const said = document.servers.flatMap(saidBy);

    return environmentResources([{ sourceId: document.sourceId, environments: said }], {
        variablesOf: (group) => variablesOf(eachOnce(group), 'environment'),
        originOf: (sourceId, fingerprint) => ({ kind: 'asyncapi', sourceId, fingerprint }),
    });
}

/** Values with no environment to say them go to one named after the connection. */
function saidBy(server: InteropServer): Said[] {
    const beside = besideOf(server);
    const variables = Object.entries(beside?.variables ?? {}).map(([name, value]) => ({
        name,
        value: value ?? '',
        enabled: true,
        secret: value === null,
    }));

    if (beside === undefined || (beside.environment === undefined && variables.length === 0)) {
        return [];
    }

    return [{ name: beside.environment ?? beside.name, variables }];
}

/** A variable two connections of one environment both name is one variable. */
function eachOnce(group: readonly Said[]): InteropVariable[] {
    const byName = new Map(
        group.flatMap(({ variables }) => variables).map((each) => [each.name, each]),
    );

    return [...byName.values()];
}
