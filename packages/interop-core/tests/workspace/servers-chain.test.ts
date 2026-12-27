import type { CollectionItem, Connection, Environment, Variable } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { connectionServersOf } from '../../src/workspace/servers-of-connections.js';
import { requestServersOf } from '../../src/workspace/request-servers.js';
import { requestsOfWorkspace } from '../../src/workspace/requests-of-workspace.js';
import type { WorkspaceData } from '../../src/workspace/workspace-data.js';
import { workspaceOutline } from '../../src/workspace/workspace-outline.js';

function variable(name: string, value: string, secret = false): Variable {
    return { name, value, enabled: true, secret };
}

function environment(name: string, variables: Variable[]): Environment {
    return { id: name, name, variables };
}

function request(name: string, url: string): CollectionItem {
    return { kind: 'request', name, tags: [], body: { method: 'GET', url } };
}

/** The base of each collection is only another name for a variable of the environment. */
function collection(name: string, base: string): WorkspaceData['collections'][number] {
    return {
        name,
        settings: {
            variables: [{ name: 'baseUrl', value: base, enabled: true, secret: false }],
            headers: [],
        },
        folders: [],
        items: [request(`${name} list`, `{{baseUrl}}/${name}`)],
    };
}

function workspace(environments: Environment[], bases: string[]): WorkspaceData {
    return {
        name: 'Access',
        connections: [],
        environments,
        globals: [],
        docs: [],
        collections: bases.map((base, at) => collection(`c${String(at)}`, base)),
    };
}

const ENVIRONMENTS = [
    environment('Local', [
        variable('authUrl', 'http://localhost:4000'),
        variable('apiUrl', 'http://localhost:4100'),
    ]),
    environment('Production', [
        variable('authUrl', 'https://auth.example.com'),
        variable('apiUrl', 'https://api.example.com'),
    ]),
];

function serversOf(data: WorkspaceData) {
    const requests = requestsOfWorkspace(data);
    const servers = requestServersOf(data, requests);

    return { root: servers.root, own: requests.map((each) => servers.of(each)) };
}

function addressesOf(servers: { name: string; url: string }[] | undefined) {
    return servers?.map(({ name, url }) => [name, url]);
}

describe('a server told through a chain of variables', () => {
    it('gives one server per environment, as the variable written directly does', () => {
        const chained = serversOf(workspace(ENVIRONMENTS, ['{{authUrl}}', '{{apiUrl}}']));

        expect(addressesOf(chained.root)).toEqual([
            ['Local', 'http://localhost:4000'],
            ['Production', 'https://auth.example.com'],
        ]);
        expect(chained.root.map(({ variables }) => variables)).toEqual([{}, {}]);
        expect(chained.own[0]).toBeUndefined();
        expect(addressesOf(chained.own[1])).toEqual([
            ['Local', 'http://localhost:4100'],
            ['Production', 'https://api.example.com'],
        ]);
    });

    it('fills the defaults of an address with what a send would write', () => {
        const local = environment('Local', [
            variable('authUrl', 'http://127.0.0.1:{{port}}'),
            variable('port', '{{realPort}}'),
            variable('realPort', '4000'),
        ]);
        const [server] = serversOf(workspace([local], ['{{authUrl}}'])).root;

        expect(server).toMatchObject({
            url: 'http://127.0.0.1:{port}',
            variables: { port: { default: '4000' } },
        });
    });

    it('ends on variables that name each other, and tells no value', () => {
        const local = environment('Local', [
            variable('authUrl', '{{baseUrl}}'),
            variable('loop', '{{loop}}/x'),
        ]);
        const { root } = serversOf(workspace([local], ['{{authUrl}}']));
        const [server] = root;

        expect(server?.url).toBe('{baseUrl}');
        expect(server?.variables).toEqual({ baseUrl: { default: '' } });
    });

    it('never tells a secret reached through the chain', () => {
        const local = environment('Local', [variable('authUrl', 'http://hidden.example', true)]);
        const { root } = serversOf(workspace([local], ['{{authUrl}}']));

        expect(JSON.stringify(root)).not.toContain('hidden');
    });

    it('keeps in the export the environment that only gives the end of the chain', () => {
        const nodes = workspaceOutline(
            workspace(ENVIRONMENTS, ['{{authUrl}}']),
            {},
            { asServer: { noAddress: 'noServerAddress' }, collection: {}, folder: {} },
        );

        expect(
            nodes.filter(({ kind }) => kind === 'environment').map(({ reason }) => reason),
        ).toEqual([undefined, undefined]);
    });

    it('dials a connection through the chain too', () => {
        const connection: Connection = {
            id: 'live',
            name: 'Live',
            transport: 'websocket',
            url: '{{socketUrl}}/live',
            headers: [],
            environmentId: null,
        };
        const data: WorkspaceData = {
            ...workspace(
                [
                    environment('Local', [
                        variable('socketUrl', '{{authSocket}}'),
                        variable('authSocket', 'ws://localhost:4000'),
                    ]),
                ],
                [],
            ),
            connections: [connection],
        };
        const [offered] = connectionServersOf(data);

        expect(offered?.server.url).toBe('ws://localhost:4000/live');
    });
});
