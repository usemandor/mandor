import { describe, expect, it } from 'vitest';

import { CONNECTION_BESIDE } from '../../src/workspace/connection-beside.js';
import type { WorkspaceData } from '../../src/workspace/workspace-data.js';
import { workspaceToIr } from '../../src/workspace/workspace-to-interop.js';

function environment(id: string, name: string, values: Record<string, string>) {
    return {
        id,
        name,
        variables: Object.entries(values).map(([each, value]) => ({
            name: each,
            value,
            enabled: true,
            secret: each === 'token',
        })),
    };
}

const FEED = {
    id: 'feed',
    name: 'Feed',
    transport: 'websocket' as const,
    url: '{{scheme}}://{{host}}/tickets/{{token}}',
    headers: [],
    environmentId: null,
};

const DATA: WorkspaceData = {
    name: 'Desk',
    connections: [FEED],
    environments: [
        environment('local', 'Local', { scheme: 'ws', host: 'localhost:3000', token: '' }),
        environment('prod', 'Production', { scheme: 'wss', host: 'ws.desk.test', token: 's3cr3t' }),
        environment('other', 'Other', { unrelated: 'x' }),
    ],
    defaultEnvironment: 'prod',
    globals: [],
    docs: [],
    collections: [],
};

describe('the servers of a connection with no environment of its own', () => {
    const { servers } = workspaceToIr(DATA);

    it('are one per environment that gives its address a value, the default one first', () => {
        expect(servers.map(({ name, protocol, url }) => [name, protocol, url])).toEqual([
            ['Feed (Production)', 'wss', 'wss://{host}/tickets/{token}'],
            ['Feed (Local)', 'ws', 'ws://{host}/tickets/{token}'],
        ]);
        expect(servers[0]?.variables).toEqual({
            host: { default: 'ws.desk.test' },
            token: { default: '' },
        });
    });

    it('say beside them what was written, with no value of a secret', () => {
        expect(servers[0]?.extras[CONNECTION_BESIDE]).toEqual({
            name: 'Feed',
            url: '{{scheme}}://{{host}}/tickets/{{token}}',
            environment: 'Production',
            variables: { scheme: 'wss', host: 'ws.desk.test', token: null },
        });
        expect(JSON.stringify(servers)).not.toContain('s3cr3t');
    });

    it('are one, under its own name, when a single environment answers', () => {
        const one = workspaceToIr({ ...DATA, environments: DATA.environments.slice(1, 2) });

        expect(one.servers.map(({ name }) => name)).toEqual(['Feed']);
        expect(one.servers[0]?.extras[CONNECTION_BESIDE]).toMatchObject({
            environment: 'Production',
        });
    });
});

describe('the server of a connection with its own environment', () => {
    it('is one, and says the environment is its own', () => {
        const { servers } = workspaceToIr({
            ...DATA,
            connections: [{ ...FEED, environmentId: 'local' }],
        });

        expect(servers).toHaveLength(1);
        expect(servers[0]?.extras[CONNECTION_BESIDE]).toMatchObject({
            environment: 'Local',
            ownEnvironment: true,
        });
    });
});

describe('the servers a channel is offered on', () => {
    it('are every one of the connections that carry it', () => {
        const chat = { ...FEED, id: 'chat', name: 'Chat', transport: 'socketio' as const };
        const item = {
            id: 'say',
            kind: 'message',
            name: 'say',
            tags: [],
            body: { channel: 'ticket.say', payload: '{}' },
        };
        const { channels } = workspaceToIr({
            ...DATA,
            connections: [FEED, chat],
            collections: [
                {
                    name: 'Tickets',
                    settings: { variables: [], headers: [] },
                    folders: [],
                    items: [item],
                },
            ],
        });

        expect(channels[0]?.servers).toEqual(['Feed (Local)', 'Feed (Production)']);
    });
});
