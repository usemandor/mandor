import type { CollectionItem } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import type { InteropServer } from '../../src/ir/interop-document.js';
import {
    serversOfLiteralUrls,
    serversOfWorkspace,
} from '../../src/workspace/servers-of-workspace.js';
import type { WorkspaceData } from '../../src/workspace/workspace-data.js';

function request(url: string): CollectionItem {
    return {
        kind: 'request',
        name: url,
        tags: [],
        body: { method: 'GET', url, body: { type: 'none' }, examples: [], settings: {} },
    };
}

const WORKSPACE: WorkspaceData = {
    name: 'Pagos',
    connections: [],
    environments: [
        {
            id: 'prod',
            name: 'Production',
            variables: [
                { name: 'baseUrl', value: 'https://api.example.com', enabled: true, secret: false },
            ],
        },
    ],
    globals: [],
    docs: [],
    collections: [],
};

function server(url: string, name = url): InteropServer {
    return { name, url, protocol: 'https', security: [], variables: {}, extras: {} };
}

describe('the servers the written addresses of the requests say', () => {
    it('is each scheme and host once, in the order the requests come', () => {
        expect(
            serversOfLiteralUrls(
                [
                    'https://api.example.com/orders?page=1',
                    'http://localhost:8080/health',
                    'https://api.example.com/refunds',
                ],
                [],
            ),
        ).toEqual([
            {
                name: 'api.example.com',
                url: 'https://api.example.com',
                protocol: 'https',
                security: [],
                variables: {},
                extras: {},
            },
            {
                name: 'localhost:8080',
                url: 'http://localhost:8080',
                protocol: 'http',
                security: [],
                variables: {},
                extras: {},
            },
        ]);
    });

    it('leaves out an address an environment already says, or one the environment writes', () => {
        expect(
            serversOfLiteralUrls(
                [
                    'https://api.example.com/orders',
                    '{{baseUrl}}/pets',
                    'https://{{host}}/x',
                    '/relative',
                ],
                [server('https://api.example.com/')],
            ),
        ).toEqual([]);
    });

    it('never names two servers alike, since operations point at them by name', () => {
        expect(
            serversOfLiteralUrls(
                ['https://api.example.com/a'],
                [server('https://other', 'api.example.com')],
            ).map(({ name }) => name),
        ).toEqual(['api.example.com (2)']);
    });
});

describe('the servers of a workspace', () => {
    const REQUESTS = [
        request('{{baseUrl}}/orders'),
        request('https://api.example.com/refunds'),
        request('https://partners.example.com/v1/feed'),
    ];

    it('are its environments when one says a server, and never the addresses written out', () => {
        expect(serversOfWorkspace(WORKSPACE, REQUESTS).map(({ name, url }) => [name, url])).toEqual(
            [['Production', 'https://api.example.com']],
        );
    });

    it('are the hosts the requests write out when no environment says one', () => {
        expect(
            serversOfWorkspace({ ...WORKSPACE, environments: [] }, REQUESTS).map(
                ({ name, url }) => [name, url],
            ),
        ).toEqual([
            ['api.example.com', 'https://api.example.com'],
            ['partners.example.com', 'https://partners.example.com'],
        ]);
    });

    it('are none of HTTP while no request speaks it', () => {
        expect(serversOfWorkspace(WORKSPACE, [])).toEqual([]);
    });

    it('reads each connection against its own environment, even one that stays behind', () => {
        const host = (value: string) => [{ name: 'host', value, enabled: true, secret: false }];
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
            environments: [{ id: 'prod', name: 'Production', variables: host('a.test') }],
        };
        const told = (each: WorkspaceData) =>
            serversOfWorkspace(each, []).map(({ variables }) => variables['host']?.default);

        expect(told(data)).toEqual(['a.test', '']);
        expect(
            told({ ...data, environments: [], connectionEnvironments: data.environments }),
        ).toEqual(['a.test', '']);
    });
});
