import { type WorkspaceData, workspaceToIr } from '@mandor/interop-core';
import type { CollectionItem, Connection } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { parseAsyncapiDocument } from '../../../src/asyncapi/document/parse-asyncapi-document.js';
import { irToDocument } from '../../../src/asyncapi/export/interop-to-document.js';
import { documentToInterop } from '../../../src/asyncapi/import/document-to-interop.js';
import { importResourcesOf } from '../../../src/asyncapi/import/import-resources.js';

const PLANT: Connection = {
    id: 'planta',
    name: 'Planta',
    transport: 'mqtt',
    url: 'mqtts://broker.test:8883',
    headers: [],
    environmentId: null,
    mqtt: {
        version: '5',
        clientId: 'panel',
        cleanStart: false,
        sessionExpirySeconds: 60,
        keepaliveSeconds: 30,
        will: {
            topic: 'estado/panel',
            payload: 'caído',
            qos: 1,
            retain: true,
            delaySeconds: 5,
        },
        userProperties: [{ key: 'site', value: 'norte', enabled: true }],
        alpn: ['mqtt'],
        maximumMessageSizeKiB: 64,
        verifyCertificate: false,
    },
    subscriptions: [
        {
            destination: 'planta/+/temperatura',
            enabled: true,
            color: 'blue',
            mqtt: { qos: 1, noLocal: true, retainAsPublished: true, retainHandling: 2 },
        },
        { destination: 'planta/#', enabled: false },
    ],
};

const ORDER: CollectionItem = {
    kind: 'mqtt',
    name: 'Arrancar',
    tags: [],
    body: {
        topic: 'planta/bomba/orden',
        qos: 2,
        retain: true,
        properties: {
            contentType: 'application/json',
            responseTopic: 'planta/bomba/respuesta',
            correlationData: 'abc',
            messageExpirySeconds: 30,
            userProperties: [{ key: 'by', value: 'desk', enabled: true }],
        },
        direction: 'outgoing',
        payload: '{"on":true}',
        payloadType: 'json',
    },
};

const DRAFT: CollectionItem = {
    kind: 'mqtt',
    name: 'Sin destino',
    tags: [],
    body: { direction: 'outgoing', payload: '', payloadType: 'text' },
};

function workspaceOf(connections: Connection[], items: CollectionItem[]): WorkspaceData {
    return {
        name: 'Planta',
        connections,
        environments: [],
        globals: [],
        docs: [],
        collections: [
            { name: 'Bombas', settings: { variables: [], headers: [] }, items, folders: [] },
        ],
    };
}

async function returned(connections: Connection[], items: CollectionItem[]) {
    const document = JSON.stringify(irToDocument(workspaceToIr(workspaceOf(connections, items))));
    const resources = importResourcesOf(await documentToInterop(document));

    return {
        document,
        connection: resources.find(({ place }) => place === 'connection')?.fields,
        items: resources.filter(({ place }) => place === 'item'),
    };
}

describe('an MQTT workspace that leaves as AsyncAPI and comes back', () => {
    it('keeps the connection whole, but for the certificate check a document never turns off', async () => {
        const { connection } = await returned([PLANT], [ORDER]);
        const { verifyCertificate, ...mqtt } = PLANT.mqtt ?? {};

        expect(verifyCertificate).toBe(false);
        expect(connection).toMatchObject({
            transport: 'mqtt',
            url: PLANT.url,
            mqtt,
            subscriptions: PLANT.subscriptions,
        });
        expect(connection).not.toHaveProperty('bindings');
        expect(connection?.['mqtt']).not.toHaveProperty('verifyCertificate');
    });

    it('keeps each message with its topic and how it is published', async () => {
        const { items } = await returned([PLANT], [ORDER, DRAFT]);
        const [order, draft] = items;

        expect(order?.itemKind).toBe('mqtt');
        expect(order?.fields).toMatchObject({
            topic: 'planta/bomba/orden',
            qos: 2,
            retain: true,
            properties: ORDER.body['properties'],
        });
        expect(order?.fields).not.toHaveProperty('channel');
        expect(order?.fields).not.toHaveProperty('bindings');
        expect(draft?.itemKind).toBe('mqtt');
        expect(draft?.fields).not.toHaveProperty('topic');
    });

    it('says it in the words of the format, which its parser accepts', async () => {
        const { document } = await returned([PLANT], [ORDER]);
        const { raw } = await parseAsyncapiDocument(document);
        const written = JSON.parse(JSON.stringify(raw)) as Record<string, unknown>;

        expect(written['servers']).toMatchObject({
            Planta: {
                protocol: 'secure-mqtt',
                protocolVersion: '5',
                bindings: {
                    mqtt: {
                        clientId: 'panel',
                        cleanSession: false,
                        keepAlive: 30,
                        sessionExpiryInterval: 60,
                        maximumPacketSize: 65_536,
                        lastWill: { topic: 'estado/panel', message: 'caído', qos: 1 },
                        bindingVersion: '0.2.0',
                    },
                },
            },
        });
        expect(document).toContain('"messageExpiryInterval":30');
        expect(document).toContain('"correlationData":{"type":"string","const":"abc"}');
    });

    it('tells the broker apart from a WebSocket beside it', async () => {
        const socket: Connection = {
            id: 'ws',
            name: 'Avisos',
            transport: 'websocket',
            url: 'wss://a.test',
            headers: [],
            environmentId: null,
        };
        const alert: CollectionItem = {
            kind: 'message',
            name: 'avisar',
            tags: [],
            body: { channel: 'avisos', direction: 'outgoing', payload: '', payloadType: 'text' },
        };
        const { items } = await returned([PLANT, socket], [ORDER, alert]);

        expect(items.map(({ itemKind }) => itemKind)).toEqual(['mqtt', 'message']);
    });

    it('dials a broker behind a WebSocket with the address as written', async () => {
        const behind: Connection = { ...PLANT, url: 'ws://broker.test/mqtt' };
        const { connection } = await returned([behind], [ORDER]);

        expect(connection).toMatchObject({ transport: 'mqtt', url: 'ws://broker.test/mqtt' });
    });
});
