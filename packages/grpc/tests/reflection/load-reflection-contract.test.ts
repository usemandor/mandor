import { status as Status } from '@grpc/grpc-js';
import descriptor from 'protobufjs/ext/descriptor.js';
import { describe, expect, it } from 'vitest';

import { loadReflectionContract } from '../../src/reflection/load-reflection-contract.js';
import type { ReflectionOptions } from '../../src/reflection/reflection-stream.js';
import { startReflectionServer, type ReflectionSettings } from '../support/reflection-server.js';
import { started } from '../support/started.js';

async function read(settings: ReflectionSettings = {}, options: Partial<ReflectionOptions> = {}) {
    const server = await started(startReflectionServer(settings));
    const loaded = await loadReflectionContract({ url: server.url, ...options });

    return { server, ...loaded };
}

const ITEM = {
    itemId: 'a',
    price: { currency: 'PEN', units: '9007199254740993' },
    addedAt: '2026-12-31T10:00:00Z',
    stock: { lima: 2 },
    code: 'x',
    kind: 'KIND_BOOK',
    rank: 0,
    extra: { '@type': 'type.googleapis.com/shop.money.Money', currency: 'USD' },
    note: 'hi',
    parent: { itemId: 'b' },
};

describe('a contract read from a server', () => {
    it('describes the listed services and nothing else', async () => {
        const { contract, missing, version, server } = await read();

        expect(version).toBe('v1');
        expect(missing).toEqual([]);
        expect(contract.services).toMatchObject([
            {
                name: 'shop.Shop',
                methods: [
                    { name: 'Get', kind: 'unary', path: '/shop.Shop/Get', input: 'shop.Item' },
                    { name: 'Watch', kind: 'server' },
                ],
            },
        ]);
        expect(server.asked).toMatchObject([
            { listServices: '*' },
            { fileContainingSymbol: 'shop.Shop' },
            { fileByFilename: 'money.proto' },
            { fileByFilename: 'google/protobuf/timestamp.proto' },
            { fileByFilename: 'google/protobuf/any.proto' },
            { fileByFilename: 'google/protobuf/wrappers.proto' },
        ]);
    });

    it('reads and writes messages by the descriptors as by a .proto', async () => {
        const { contract } = await read({ closure: true });
        const bytes = contract.encode('shop.Item', JSON.stringify(ITEM));

        expect(contract.decode('shop.Item', bytes, { includeDefaults: false })).toEqual(ITEM);
        expect(contract.describeMessage('shop.Item').fields).toContainEqual(
            expect.objectContaining({ name: 'itemId', protoName: 'item_id', presence: false }),
        );
        expect(contract.exampleInputOf('shop.Item')).toMatchObject({ itemId: '', rank: 0 });
    });

    it('asks for each file once when the server sends the imports along', async () => {
        const { server } = await read({ closure: true });

        expect(server.asked).toHaveLength(2);
    });

    it('fills in the Google files the server does not send', async () => {
        const without = ['google/protobuf/timestamp.proto', 'google/protobuf/any.proto'];
        const { contract } = await read({ without });
        const text = '{"addedAt": "2026-12-31T10:00:00Z"}';
        const bytes = contract.encode('shop.Item', text);

        expect(contract.decode('shop.Item', bytes, { includeDefaults: false })).toEqual(
            JSON.parse(text),
        );
    });

    it('says which file was not sent when something needs it', async () => {
        await expect(read({ without: ['money.proto'] })).rejects.toMatchObject({
            kind: 'failed',
            message: expect.stringContaining('the server did not send money.proto') as string,
        });
    });

    it('names the services it lists and does not describe', async () => {
        const { contract, missing } = await read({ services: ['shop.Shop', 'shop.Ghost'] });

        expect(missing).toEqual([{ service: 'shop.Ghost', reason: 'not found' }]);
        expect(contract.services.map((service) => service.name)).toEqual(['shop.Shop']);
    });

    it('sends the metadata of the request', async () => {
        const { server } = await read(
            { closure: true },
            { metadata: [{ key: 'authorization', value: 'Bearer t' }] },
        );

        expect(server.metadata[0]?.get('authorization')).toEqual(['Bearer t']);
    });
});

describe('the version of reflection', () => {
    it('falls back to v1alpha when there is no v1', async () => {
        const { version, server } = await read({ versions: ['v1alpha'], closure: true });

        expect(version).toBe('v1alpha');
        expect(server.versions).toEqual(['v1alpha']);
    });

    it('says a server without reflection has none', async () => {
        await expect(read({ versions: [] })).rejects.toMatchObject({
            kind: 'unsupported',
            end: { code: 12, source: 'server' },
        });
    });

    it('does not try the older one after any other failure', async () => {
        const server = await started(
            startReflectionServer({
                versions: ['v1', 'v1alpha'],
                fail: { code: Status.UNAUTHENTICATED, details: 'who are you' },
            }),
        );

        await expect(loadReflectionContract({ url: server.url })).rejects.toMatchObject({
            kind: 'failed',
            message: 'who are you',
            end: { code: 16, source: 'server' },
        });
        expect(server.versions).toEqual(['v1']);
    });
});

describe('answers a server should not give', () => {
    it('fails on a descriptor naming a type nobody declares', async () => {
        const file = descriptor.FileDescriptorProto.encode(
            descriptor.FileDescriptorProto.fromObject({
                name: 'x.proto',
                messageType: [
                    { name: 'X', field: [{ name: 'y', number: 1, type: 11, typeName: '.no.Y' }] },
                ],
            }),
        ).finish();
        const answer: ReflectionSettings['answer'] = (asked) =>
            asked.listServices === undefined
                ? { fileDescriptorResponse: { fileDescriptorProto: [file] } }
                : undefined;

        await expect(read({ answer })).rejects.toMatchObject({
            kind: 'failed',
            message: expect.not.stringContaining('did not send') as string,
        });
    });

    it('stops a server that never stops sending files', async () => {
        const files = Array.from({ length: 2001 }, (_, index) =>
            descriptor.FileDescriptorProto.encode(
                descriptor.FileDescriptorProto.fromObject({ name: `${String(index)}.proto` }),
            ).finish(),
        );
        const answer: ReflectionSettings['answer'] = (asked) =>
            asked.listServices === undefined
                ? { fileDescriptorResponse: { fileDescriptorProto: files } }
                : undefined;

        await expect(read({ answer })).rejects.toThrow('over 2000 files');
    });

    it.each<[string, ReflectionSettings['answer'], string]>([
        [
            'an error to the list',
            () => ({ errorResponse: { errorCode: 13, errorMessage: 'broken' } }),
            'broken',
        ],
        ['no list at all', () => ({ validHost: 'x' }), 'did not list its services'],
        [
            'a descriptor that is not one',
            (asked) =>
                asked.listServices === undefined
                    ? { fileDescriptorResponse: { fileDescriptorProto: [Buffer.from('\u0007')] } }
                    : undefined,
            'cannot be read',
        ],
    ])('fails on %s', async (_, answer, message) => {
        await expect(read(answer === undefined ? {} : { answer })).rejects.toMatchObject({
            kind: 'failed',
            message: expect.stringContaining(message) as string,
        });
    });
});
