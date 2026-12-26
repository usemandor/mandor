import type { Environment, Variable } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { requestServersOf } from '../../src/workspace/request-servers.js';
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

describe('the servers of one request', () => {
    const REQUESTS = [
        request('{{baseUrl}}/orders'),
        request('https://api.example.com/refunds'),
        request('https://partners.example.com/v1/feed'),
    ];

    it('gives a request with a server of its own the list of it, and none to the rest', () => {
        const servers = requestServersOf(WORKSPACE, REQUESTS);

        expect(servers.of(REQUESTS[0] ?? request(''))).toBeUndefined();
        expect(servers.of(request('/relative'))).toBeUndefined();
        expect(servers.of(request('https://partners.example.com/v1/feed'))).toEqual([
            {
                name: 'partners.example.com',
                url: 'https://partners.example.com',
                protocol: 'https',
                security: [],
                variables: {},
                extras: {},
            },
        ]);
    });

    it('keeps the url a variable head was written with, to read it back', () => {
        const workspace = {
            ...WORKSPACE,
            environments: [
                environment('Production', [
                    variable('baseUrl', 'https://api.example.com'),
                    variable('authUrl', 'https://auth.example.com'),
                ]),
            ],
        };
        const requests = [request('{{baseUrl}}/orders'), request('{{authUrl}}/token')];

        expect(requestServersOf(workspace, requests).of(requests[1] ?? request(''))).toEqual([
            {
                name: 'Production',
                url: 'https://auth.example.com',
                protocol: 'https',
                security: [],
                variables: {},
                extras: { 'x-mandor-url': '{{authUrl}}' },
            },
        ]);
    });

    it('gives a folder that overrides the address a server of its own', () => {
        const folder = level('f', [variable('baseUrl', 'https://mock.test')]);
        const requests = [
            request('{{baseUrl}}/a'),
            request('{{baseUrl}}/b', [folder, level('c', [])]),
        ];
        const servers = requestServersOf(WORKSPACE, requests);

        expect(servers.of(requests[1] ?? request(''))?.map(({ url }) => url)).toEqual([
            'https://mock.test',
        ]);
    });
});
