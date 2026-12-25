import { describe, expect, it } from 'vitest';

import { documentToInterop } from '../../../src/asyncapi/import/document-to-interop.js';
import { documentSourceId } from '../../../src/asyncapi/document/document-source-id.js';
import { interopDocumentSchema } from '@mandor/interop-core';

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

function textOf(fixture: string): string {
    return readFileSync(fileURLToPath(new URL(`../fixtures/${fixture}`, import.meta.url)), 'utf8');
}

const IMPORTED = new Map<string, ReturnType<typeof documentToInterop>>();

/** What a fixture imports as, parsed once for the file: parsing a document is most of a test. */
function irOf(fixture: string): ReturnType<typeof documentToInterop> {
    const known = IMPORTED.get(fixture);

    if (known !== undefined) {
        return known;
    }

    const imported = documentToInterop(textOf(fixture));

    IMPORTED.set(fixture, imported);

    return imported;
}

describe('documentToInterop', () => {
    it('names the document after the service, which is who it is whatever its text says', async () => {
        for (const fixture of ['pasarela-2.yaml', 'pasarela-3.yaml']) {
            const ir = await irOf(fixture);

            expect(ir.name).toBe('Pasarela');
            expect(ir.sourceId).toBe(documentSourceId(undefined, 'Pasarela'));
        }
    });

    it('takes the id the document gives its service for who it is', async () => {
        const ir = await documentToInterop(
            JSON.stringify({
                asyncapi: '3.0.0',
                id: 'urn:example:pasarela',
                info: { title: 'Pasarela', version: '2' },
            }),
        );

        expect(ir.sourceId).toBe('urn:example:pasarela');
    });

    it('keeps what the document says of itself, in both format versions', async () => {
        for (const fixture of ['pasarela-2.yaml', 'pasarela-3.yaml']) {
            const ir = await irOf(fixture);

            expect(ir.description).toBe('Envía pedidos a la pasarela y recibe sus recibos.');
        }
    });

    it('produces IR that meets the shared schema, in both format versions', async () => {
        for (const fixture of ['pasarela-2.yaml', 'pasarela-3.yaml']) {
            const ir = await irOf(fixture);

            expect(interopDocumentSchema.safeParse(ir).success).toBe(true);
        }
    });

    it('builds one connection out of the one server the document offers, with its security', async () => {
        for (const fixture of ['pasarela-2.yaml', 'pasarela-3.yaml']) {
            const ir = await irOf(fixture);

            expect(ir.servers).toHaveLength(1);
            expect(ir.servers[0]).toMatchObject({
                name: 'produccion',
                url: 'wss://pasarela.ejemplo.com:443/v1',
                protocol: 'wss',
                security: ['token-portador'],
            });
            expect(ir.security['token-portador']).toMatchObject({ type: 'http' });
        }
    });

    it('keeps the wire address of every channel, and what the channel says it is for', async () => {
        for (const fixture of ['pasarela-2.yaml', 'pasarela-3.yaml']) {
            const ir = await irOf(fixture);
            const addresses = ir.channels.map((channel) => channel.address).sort();

            expect(addresses).toEqual([
                'avisos/salientes',
                'pedidos/entrantes',
                'recibos/salientes',
            ]);
            expect(
                ir.channels.find((channel) => channel.address === 'pedidos/entrantes')?.description,
            ).toBe('Pedidos que entran a la pasarela');
        }
    });

    it('turns every operation with the arrow already flipped towards Mandor', async () => {
        for (const fixture of ['pasarela-2.yaml', 'pasarela-3.yaml']) {
            const ir = await irOf(fixture);
            const directionOf = Object.fromEntries(
                ir.operations.map((op) => [op.name, op.direction]),
            );

            expect(directionOf['registrarPedido']).toBe('incoming');
            expect(directionOf['recibirRecibo']).toBe('outgoing');
            expect(directionOf['notificarRecibo']).toBe('outgoing');
        }
    });

    it('embeds the shared payload schema in both messages that use it', async () => {
        for (const fixture of ['pasarela-2.yaml', 'pasarela-3.yaml']) {
            const ir = await irOf(fixture);
            const texts = ir.operations
                .filter((op) => op.name === 'recibirRecibo' || op.name === 'notificarRecibo')
                .map((op) => ir.payloadSchemas[op.message?.payloadSchema ?? '']?.text);

            expect(texts).toHaveLength(2);

            for (const text of texts) {
                expect(text).toContain('"total"');
                expect(text).not.toContain('$ref');
            }
        }
    });

    it('registers one schema under the name the document gave it, when both versions agree', async () => {
        const ir = await irOf('pasarela-2.yaml');

        expect(Object.keys(ir.payloadSchemas)).toContain('reciboEmitido');
        expect(
            ir.operations.find((op) => op.name === 'recibirRecibo')?.message?.payloadSchema,
        ).toBe('reciboEmitido');
    });

    it('keeps the examples the document shipped, as written', async () => {
        for (const fixture of ['pasarela-2.yaml', 'pasarela-3.yaml']) {
            const ir = await irOf(fixture);
            const message = ir.operations.find((op) => op.name === 'recibirRecibo')?.message;

            expect(message?.examples).toHaveLength(1);
            expect(message?.examples[0]).toContain('42.5');
            expect(message?.payloadType).toBe('json');
        }
    });

    it('keeps the keys it does not know instead of dropping them', async () => {
        for (const fixture of ['pasarela-2.yaml', 'pasarela-3.yaml']) {
            const ir = await irOf(fixture);

            expect(ir.extras['x-zona']).toBe('eu-oeste');
        }
    });
});

/** A Socket.IO document as its community writes one: a channel per namespace, a message per event. */
function socketIoDocument(address: string): string {
    return JSON.stringify({
        asyncapi: '3.0.0',
        info: { title: 'Chat', version: '1' },
        servers: { unico: { host: 'chat.test', protocol: 'socket.io' } },
        channels: { sala: { address, messages: { unirse: {}, salir: {} } } },
        operations: { hablar: { action: 'receive', channel: { $ref: '#/channels/sala' } } },
    });
}

describe('a document of a server that also talks', () => {
    it('counts the messages the server sends, which no collection holds', async () => {
        const channel = { $ref: '#/channels/pedidos' };
        const document = (operations: object): string =>
            JSON.stringify({
                asyncapi: '3.0.0',
                info: { title: 'Pedidos', version: '1' },
                channels: { pedidos: { address: 'pedidos', messages: { creado: {}, roto: {} } } },
                operations,
            });
        const asks = { action: 'receive', channel };
        const talking = await documentToInterop(
            document({ asks, tells: { ...asks, action: 'send' } }),
        );
        const listening = await documentToInterop(document({ asks }));

        expect(talking.notes).toEqual([{ code: 'incomingLeftOut', values: { count: '2' } }]);
        expect(listening.notes).toEqual([]);
    });
});

describe('a document of Socket.IO', () => {
    it('says each event by the message of its namespace, and names the namespace to join', async () => {
        const ir = await documentToInterop(socketIoDocument('/chat'));

        expect(ir.operations.map(({ event, transport }) => [event, transport])).toEqual([
            ['unirse', 'socketio'],
            ['salir', 'socketio'],
        ]);
        expect(ir.notes).toEqual([
            { code: 'namespaceOnConnection', values: { namespace: '/chat' } },
        ]);
        expect(interopDocumentSchema.safeParse(ir).success).toBe(true);
    });

    it('has nothing to join when its events travel in the root namespace', async () => {
        const ir = await documentToInterop(socketIoDocument('/'));

        expect(ir.operations.map(({ event }) => event)).toEqual(['unirse', 'salir']);
        expect(ir.notes).toEqual([]);
    });

    it('takes the address for the event when it is no path', async () => {
        const ir = await documentToInterop(socketIoDocument('mensaje'));

        expect(ir.operations.every(({ event }) => event === undefined)).toBe(true);
        expect(ir.notes).toEqual([]);
    });
});
