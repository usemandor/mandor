import {
    authNamed,
    environmentFingerprint,
    type ImportResource,
    type InteropDocument,
    type InteropServer,
    slugFor,
} from '@mandor/interop-core';
import type { Variable } from '@mandor/schema';

import { workspaceAuthOf } from './workspace-auth.js';

const NO_SERVER: InteropServer = {
    name: 'default',
    url: '',
    protocol: 'http',
    security: [],
    variables: {},
    extras: {},
};

/**
 * One environment per server the document offers: the address as `baseUrl`, a variable for each
 * `{name}` the address takes, what the servers of its operations named after it say, and an empty
 * one for each thing the auth will ask for, so the person sees what is left to fill. No variable is
 * secret: the mark is the person's to put.
 */
export function environmentResourcesOf(document: InteropDocument): ImportResource[] {
    const servers = document.servers.length === 0 ? [NO_SERVER] : document.servers;
    const asked = authVariablesOf(document);
    const routes: string[] = [];
    const names = new Set(servers.map((server) => server.name));
    const own = document.operations.flatMap((operation) => operation.http?.servers ?? []);

    return servers.map((server) => {
        const route = slugFor(server.name, routes, 'environment');
        const theirs = own.filter((each) => each.name === server.name || !names.has(each.name));
        const variables = variablesOf(server, theirs, asked);

        routes.push(route);

        return {
            place: 'environment',
            itemKind: null,
            route,
            name: server.name,
            fields: { name: server.name, variables },
            origin: {
                kind: 'openapi',
                sourceId: document.sourceId,
                fingerprint: environmentFingerprint({ name: server.name, variables }),
            },
            degradations: [],
        };
    });
}

function variablesOf(
    server: InteropServer,
    own: readonly InteropServer[],
    asked: readonly string[],
): Variable[] {
    const entries: [string, string][] = [
        ['baseUrl', asVariables(server.url)],
        ...defaultsOf(server),
        ...own.flatMap(writtenEntriesOf),
        ...asked.map((name): [string, string] => [name, '']),
    ];
    // A variable that says only its own name says nothing, and would answer for itself for ever.
    const said = entries.filter(([name, value]) => value !== `{{${name}}}`);
    const unique = said.filter(
        ([name], index) => said.findIndex(([each]) => each === name) === index,
    );

    return unique.map(([name, value]) => ({ name, value, enabled: true, secret: false }));
}

/** What a server Mandor wrote for one operation gives to the variables its url was written with. */
function writtenEntriesOf(server: InteropServer): [string, string][] {
    const written = server.extras['x-mandor-url'];

    if (typeof written !== 'string') {
        return [];
    }

    const single = /^\{\{([^\s{}]+)\}\}$/u.exec(written)?.[1];
    const address: [string, string][] =
        single === undefined ? [] : [[single, asVariables(server.url)]];

    return [...address, ...defaultsOf(server)];
}

function defaultsOf(server: InteropServer): [string, string][] {
    return Object.entries(server.variables).map(([name, variable]) => [name, variable.default]);
}

function asVariables(url: string): string {
    return url.replace(/\{([^{}]+)\}/gu, '{{$1}}');
}

/** What every scheme Mandor can hold asks the person for, the workspace's own scheme first. */
function authVariablesOf(document: InteropDocument): string[] {
    const first = workspaceAuthOf(document);
    const mappings = [
        ...(first === undefined ? [] : [first.mapping]),
        ...Object.keys(document.security).map((name) => authNamed(name, document.security)),
    ];

    return mappings.flatMap((mapping) => ('variables' in mapping ? mapping.variables : []));
}
