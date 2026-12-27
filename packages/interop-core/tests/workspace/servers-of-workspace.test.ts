import type { Environment, Variable } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { serversOfWorkspace } from '../../src/workspace/servers-of-workspace.js';
import type { PlacedRequest } from '../../src/workspace/requests-of-workspace.js';
import type { WorkspaceData } from '../../src/workspace/workspace-data.js';

function variable(name: string, value: string, secret = false): Variable {
    return { name, value, enabled: true, secret };
}

function environment(name: string, variables: Variable[]): Environment {
    return { id: name, name, variables };
}

function request(url: string, levels: PlacedRequest['levels'] = []): PlacedRequest {
    return { url, levels };
}

function level(name: string, variables: Variable[]): PlacedRequest['levels'][number] {
    return {
        name,
        settings: { variables: variables.map((each) => ({ ...each, secret: false })), headers: [] },
    };
}

const WORKSPACE: WorkspaceData = {
    name: 'Pagos',
    connections: [],
    environments: [environment('Production', [variable('baseUrl', 'https://api.example.com')])],
    globals: [],
    docs: [],
    collections: [],
};

const NO_ENVIRONMENTS: WorkspaceData = { ...WORKSPACE, environments: [] };

function said(workspace: WorkspaceData, requests: PlacedRequest[]) {
    return serversOfWorkspace(workspace, requests).map(({ name, url, variables }) => [
        name,
        url,
        Object.fromEntries(Object.entries(variables).map(([key, each]) => [key, each.default])),
    ]);
}

describe('the server of a request is what its url carries before the path', () => {
    it('is one server for each environment that resolves it, under its name', () => {
        const workspace = {
            ...WORKSPACE,
            environments: [
                environment('Production', [variable('apiUrl', 'https://api.example.com')]),
                environment('Local', [variable('apiUrl', 'http://localhost:3000')]),
                environment('Other', [variable('unrelated', 'x')]),
            ],
        };

        expect(said(workspace, [request('{{apiUrl}}/orders')])).toEqual([
            ['Production', 'https://api.example.com', {}],
            ['Local', 'http://localhost:3000', {}],
        ]);
    });

    it('writes a head made of several variables with one brace and each default', () => {
        const workspace = {
            ...WORKSPACE,
            environments: [
                environment('Production', [
                    variable('scheme', 'https'),
                    variable('host', 'api.example.com'),
                ]),
            ],
        };

        expect(said(workspace, [request('{{scheme}}://{{host}}/v1/orders')])).toEqual([
            ['Production', '{scheme}://{host}', { scheme: 'https', host: 'api.example.com' }],
        ]);
    });

    it('puts the scheme the sender puts before an address that names none', () => {
        const workspace = {
            ...NO_ENVIRONMENTS,
            globals: [variable('host', 'localhost'), variable('port', '3000')],
        };

        expect(said(workspace, [request('{{host}}:{{port}}/x')])).toEqual([
            ['localhost:3000', 'http://{host}:{port}', { host: 'localhost', port: '3000' }],
        ]);
    });

    it('is the address written out, when it carries no variable', () => {
        expect(said(NO_ENVIRONMENTS, [request('api.example.com/orders')])).toEqual([
            ['api.example.com', 'http://api.example.com', {}],
        ]);
        expect(said(WORKSPACE, [request('https://api.other.com/orders')])).toEqual([
            ['api.other.com', 'https://api.other.com', {}],
        ]);
    });

    it('takes the value from the folders, the environment, the collection and the workspace, closest first', () => {
        const workspace = {
            ...WORKSPACE,
            environments: [environment('Production', [variable('host', 'env.test')])],
            globals: [variable('host', 'global.test')],
        };
        const folder = level('f', [variable('host', 'folder.test')]);
        const collection = level('c', [variable('host', 'collection.test')]);

        expect(said(workspace, [request('https://{{host}}/a', [folder, collection])])).toEqual([
            ['folder.test', 'https://{host}', { host: 'folder.test' }],
        ]);
        expect(said(workspace, [request('https://{{host}}/a', [collection])])).toEqual([
            ['Production', 'https://{host}', { host: 'env.test' }],
        ]);
        expect(
            said({ ...workspace, environments: [] }, [request('https://{{host}}/a', [collection])]),
        ).toEqual([['collection.test', 'https://{host}', { host: 'collection.test' }]]);
    });

    it('declares a secret or a variable nobody defines with an empty default, and tells no value', () => {
        const workspace = {
            ...WORKSPACE,
            environments: [
                environment('Production', [variable('baseUrl', 'https://s3cr3t', true)]),
            ],
        };
        const servers = serversOfWorkspace(workspace, [request('{{baseUrl}}/a')]);

        expect(servers.map(({ url, variables }) => [url, variables])).toEqual([
            ['{baseUrl}', { baseUrl: { default: '' } }],
        ]);
        expect(JSON.stringify(servers)).not.toContain('s3cr3t');
    });

    it('never names two servers alike, a connection included', () => {
        const workspace = {
            ...WORKSPACE,
            connections: [
                {
                    id: 'live',
                    name: 'Production',
                    transport: 'websocket' as const,
                    url: 'wss://a.test',
                    headers: [],
                    environmentId: null,
                },
            ],
        };

        expect(
            serversOfWorkspace(workspace, [request('{{baseUrl}}/a')]).map(({ name }) => name),
        ).toEqual(['Production', 'Production (2)']);
    });
});

describe('the servers of the document and of each operation', () => {
    const REQUESTS = [
        request('{{baseUrl}}/orders'),
        request('https://api.example.com/refunds'),
        request('https://partners.example.com/v1/feed'),
    ];

    it('gives the document the servers of `{{baseUrl}}` whenever a request uses it', () => {
        expect(said(WORKSPACE, REQUESTS)).toEqual([['Production', 'https://api.example.com', {}]]);
        expect(said(NO_ENVIRONMENTS, REQUESTS)).toEqual([
            ['baseUrl', '{baseUrl}', { baseUrl: '' }],
        ]);
    });

    it('takes the address most requests carry when none uses `{{baseUrl}}`', () => {
        const requests = [
            request('https://a.test/1'),
            request('https://b.test/2'),
            request('https://b.test/3'),
        ];

        expect(said(WORKSPACE, requests)).toEqual([['b.test', 'https://b.test', {}]]);
    });

    it('takes the environment that says `baseUrl` for requests that are a path alone', () => {
        expect(said(WORKSPACE, [request('/orders')])).toEqual([
            ['Production', 'https://api.example.com', {}],
        ]);
        expect(said(NO_ENVIRONMENTS, [request('/orders')])).toEqual([]);
    });

    it('does not say twice an address a connection already says', () => {
        const workspace: WorkspaceData = {
            ...NO_ENVIRONMENTS,
            connections: [
                {
                    id: 'c',
                    name: 'Feed',
                    transport: 'socketio',
                    url: 'https://a.test',
                    headers: [],
                    environmentId: null,
                },
            ],
        };

        expect(said(workspace, [request('https://a.test/x')])).toEqual([
            ['Feed', 'https://a.test', {}],
        ]);
    });

    it('are none of HTTP while no request speaks it', () => {
        expect(serversOfWorkspace(WORKSPACE, [])).toEqual([]);
    });

    it('reads a connection against its own environment, and one with none against those that answer', () => {
        const host = (value: string) => [variable('host', value)];
        const connection = {
            id: 'live',
            name: 'Live',
            transport: 'websocket' as const,
            url: 'wss://{{host}}',
            headers: [],
        };
        const data: WorkspaceData = {
            ...WORKSPACE,
            connections: [
                { ...connection, environmentId: 'prod' },
                { ...connection, environmentId: null },
            ],
            environments: [
                { id: 'local', name: 'Local', variables: host('localhost') },
                { id: 'prod', name: 'Production', variables: host('a.test') },
            ],
            defaultEnvironment: 'local',
        };
        const told = (each: WorkspaceData) =>
            serversOfWorkspace(each, []).map(({ variables }) => variables['host']?.default);

        expect(told(data)).toEqual(['a.test', 'localhost', 'a.test']);
        expect(
            told({ ...data, environments: [], connectionEnvironments: data.environments }),
        ).toEqual(['a.test', 'localhost', 'a.test']);
    });
});
