import { type WorkspaceData, workspaceToIr } from '@mandor/interop-core';
import type { CollectionItem, Connection } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { parseAsyncapiDocument } from '../../../src/asyncapi/document/parse-asyncapi-document.js';
import { speaksStomp } from '../../../src/asyncapi/document/speaks-stomp.js';
import { STOMP_BESIDE } from '../../../src/asyncapi/document/stomp-beside.js';
import { irToDocument } from '../../../src/asyncapi/export/interop-to-document.js';
import { stompOperationOf, withStompMessage } from '../../../src/asyncapi/export/stomp-written.js';
import { documentToInterop } from '../../../src/asyncapi/import/document-to-interop.js';
import { importResourcesOf } from '../../../src/asyncapi/import/import-resources.js';
import { stompSendRead, withoutStompRead } from '../../../src/asyncapi/import/stomp-send.js';
import { stompSettingsOf } from '../../../src/asyncapi/import/stomp-settings.js';

const QUEUES: Connection = {
    id: 'colas',
    name: 'Colas',
    transport: 'stomp',
    url: 'stomps://broker.test:61614',
    headers: [],
    environmentId: null,
    stomp: {
        version: '1.2',
        host: '/planta',
        connectHeaders: [{ key: 'client-id', value: 'planta', enabled: true }],
        heartbeatOutMs: 5000,
        heartbeatInMs: 15_000,
        maximumMessageSizeKiB: 64,
        verifyCertificate: false,
    },
    subscriptions: [
        {
            destination: '/topic/temperatura',
            enabled: true,
            color: 'blue',
            stomp: {
                ack: 'client-individual',
                headers: [{ key: 'selector', value: "sala = '1'", enabled: true }],
            },
        },
        { destination: '/queue/avisos', enabled: false },
    ],
};

const ORDER: CollectionItem = {
    kind: 'stomp',
    name: 'Arrancar',
    tags: [],
    body: {
        destination: '/queue/ordenes',
        receipt: false,
        headers: [{ key: 'persistent', value: 'true', enabled: true }],
        direction: 'outgoing',
        payload: '{"on":true}',
        payloadType: 'json',
    },
};

const DRAFT: CollectionItem = {
    kind: 'stomp',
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

describe('a STOMP workspace that leaves as AsyncAPI and comes back', () => {
    it('keeps the connection whole, but for the certificate check a document never turns off', async () => {
        const { connection } = await returned([QUEUES], [ORDER]);
        const { verifyCertificate, ...stomp } = QUEUES.stomp ?? {};

        expect(verifyCertificate).toBe(false);
        expect(connection).toMatchObject({
            transport: 'stomp',
            url: QUEUES.url,
            stomp,
            subscriptions: QUEUES.subscriptions,
        });
        expect(connection?.['stomp']).not.toHaveProperty('verifyCertificate');
    });

    it('keeps each message with its destination and how it is sent', async () => {
        const { items } = await returned([QUEUES], [ORDER, DRAFT]);
        const [order, draft] = items;

        expect(order?.itemKind).toBe('stomp');
        expect(order?.fields).toMatchObject({
            destination: '/queue/ordenes',
            receipt: false,
            headers: ORDER.body['headers'],
        });
        expect(order?.fields).not.toHaveProperty('channel');
        expect(order?.fields).not.toHaveProperty(STOMP_BESIDE);
        expect(draft?.itemKind).toBe('stomp');
        expect(draft?.fields).not.toHaveProperty('destination');
        expect(draft?.fields).not.toHaveProperty('receipt');
    });

    it('says the protocol and version in the words of the format, which its parser accepts', async () => {
        const { document } = await returned([QUEUES], [ORDER]);
        const { raw } = await parseAsyncapiDocument(document);
        const written = JSON.parse(JSON.stringify(raw)) as Record<string, unknown>;

        expect(written['servers']).toMatchObject({
            Colas: { protocol: 'stomps', protocolVersion: '1.2' },
        });
    });

    it('brings a plain address and a WebSocket back as they were written', async () => {
        const plain: Connection = { ...QUEUES, url: 'stomp://broker.test:61613' };
        const behind: Connection = { ...QUEUES, url: 'ws://broker.test/ws' };

        expect((await returned([plain], [ORDER])).connection).toMatchObject({ url: plain.url });
        expect((await returned([behind], [ORDER])).connection).toMatchObject({
            transport: 'stomp',
            url: behind.url,
        });
    });
});

describe('what a document says of STOMP beside its binding', () => {
    it('knows the brokers by their protocol', () => {
        const server = { name: 'a', url: '', extras: {}, security: [], variables: {} };

        expect(speaksStomp({ ...server, protocol: 'stomp' })).toBe(true);
        expect(speaksStomp({ ...server, protocol: 'stomps' })).toBe(true);
        expect(speaksStomp({ ...server, protocol: 'mqtt' })).toBe(false);
    });

    it('writes only what a send sets', () => {
        const message = { name: 'a' };

        expect(stompOperationOf(undefined)).toEqual({});
        expect(withStompMessage(message, {})).toEqual(message);
        expect(stompOperationOf({ receipt: true })).toEqual({ [STOMP_BESIDE]: { receipt: true } });
    });

    it('passes over what another program wrote that does not read', () => {
        const operation = { [STOMP_BESIDE]: { receipt: 'yes', noDestination: 'no' } };
        const message = { [STOMP_BESIDE]: { headers: 'none' } };

        expect(stompSendRead(operation, message)).toEqual({});
    });

    it('takes from the message what its send already holds', () => {
        const extras = { [STOMP_BESIDE]: { headers: [] }, other: 1 };

        expect(withoutStompRead({ examples: [], extras }).extras).toEqual({ other: 1 });
    });

    it('asks only for a version the protocol has', () => {
        const server = {
            name: 'a',
            url: '',
            protocol: 'stomp',
            extras: {},
            security: [],
            variables: {},
        };

        expect(stompSettingsOf({ ...server, protocolVersion: '1.1' })).toEqual({ version: '1.1' });
        expect(stompSettingsOf({ ...server, protocolVersion: '2.0' })).toBeUndefined();
        expect(stompSettingsOf(server)).toBeUndefined();
    });
});
