import { type ImportResource, type WorkspaceData, workspaceToIr } from '@mandor/interop-core';
import { describe, expect, it } from 'vitest';

import { irToDocument } from '../../../src/asyncapi/export/interop-to-document.js';
import { connectionsOfServers } from '../../../src/asyncapi/import/connections-of-servers.js';
import { documentToInterop } from '../../../src/asyncapi/import/document-to-interop.js';
import { importResourcesOf } from '../../../src/asyncapi/import/import-resources.js';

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
    connections: [
        FEED,
        { ...FEED, id: 'chat', name: 'Chat', url: '{{chatUrl}}', environmentId: 'local' },
    ],
    environments: [
        environment('local', 'Local', {
            scheme: 'ws',
            host: 'localhost:3000',
            chatUrl: 'ws://localhost:4000',
            token: '',
        }),
        environment('prod', 'Production', {
            scheme: 'wss',
            host: 'ws.desk.test',
            token: 's3cr3t',
        }),
    ],
    globals: [],
    docs: [],
    collections: [],
};

async function imported(data: WorkspaceData): Promise<ImportResource[]> {
    const document = JSON.stringify(irToDocument(workspaceToIr(data)));

    return importResourcesOf(await documentToInterop(document));
}

function placed(resources: readonly ImportResource[], place: ImportResource['place']) {
    return resources.filter((each) => each.place === place);
}

describe('connections that leave with their variables and come back', () => {
    it('are one each, written as they were', async () => {
        const connections = placed(await imported(DATA), 'connection');

        expect(connections.map(({ fields }) => [fields['name'], fields['url']])).toEqual([
            ['Feed', '{{scheme}}://{{host}}/tickets/{{token}}'],
            ['Chat', '{{chatUrl}}'],
        ]);
    });

    it('bring their values as environments, and a secret by its name alone', async () => {
        const environments = placed(await imported(DATA), 'environment');
        const byName = new Map(environments.map(({ name, fields }) => [name, fields['variables']]));

        expect(byName.get('Production')).toEqual([
            { name: 'scheme', value: 'wss', enabled: true, secret: false },
            { name: 'host', value: 'ws.desk.test', enabled: true, secret: false },
            { name: 'token', value: '', enabled: true, secret: true },
        ]);
        expect(byName.get('Local')).toContainEqual({
            name: 'chatUrl',
            value: 'ws://localhost:4000',
            enabled: true,
            secret: false,
        });
    });

    it('keep the environment a connection names as its own, and none where it named none', async () => {
        const resources = await imported(DATA);
        const local = placed(resources, 'environment').find(({ name }) => name === 'Local');
        const [feed, chat] = placed(resources, 'connection');

        expect(chat?.fields['environmentId']).toBe(local?.route);
        expect(feed?.fields).not.toHaveProperty('environmentId');
    });
});

describe('the servers of a document nobody wrote beside', () => {
    it('are a connection each, with no environment made up for them', async () => {
        const foreign = {
            asyncapi: '3.0.0',
            info: { title: 'Desk', version: '1.0.0' },
            servers: {
                one: { host: 'one.test', protocol: 'wss' },
                two: { host: 'two.test', protocol: 'wss' },
            },
        };

        const resources = connectionsOfServers(await documentToInterop(JSON.stringify(foreign)));

        expect(resources.map(({ place, name }) => [place, name])).toEqual([
            ['connection', 'one'],
            ['connection', 'two'],
        ]);
    });
});
