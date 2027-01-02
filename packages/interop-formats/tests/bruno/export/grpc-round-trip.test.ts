import type { WorkspaceData } from '@mandor/interop-core';
import type { CollectionItem } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { brunoCodec } from '../../../src/bruno/bruno-codec.js';
import { readFiles } from '../../../src/bruno/import/read-files.js';
import { MASCOTAS, SYNC_WORKSPACE } from '../support/sample-workspace.js';

const HELLO: CollectionItem = {
    kind: 'grpc',
    name: 'saludar',
    tags: [],
    body: {
        url: 'grpcs://{{host}}',
        headers: [{ key: 'x-trace', value: '{{trace}}', enabled: true }],
        grpc: { method: 'helloworld.Greeter/SayHello', message: '{"name":"{{who}}"}' },
    },
};

const WORKSPACE: WorkspaceData = {
    ...SYNC_WORKSPACE,
    collections: [{ ...MASCOTAS, folders: [], items: [HELLO] }],
};

describe('a gRPC request through the files of Bruno', () => {
    it('writes no settings of HTTP: OpenCollection has no place for them on a call', () => {
        const tuned = { ...HELLO, body: { ...HELLO.body, settings: { timeoutMs: 100 } } };
        const documents = brunoCodec.documentsOf({
            ...WORKSPACE,
            collections: [{ ...MASCOTAS, folders: [], items: [tuned] }],
        });
        const call = documents.find(({ path }) => path.endsWith('saludar.yml'));

        expect(call?.document).toHaveProperty('grpc');
        expect(call?.document).not.toHaveProperty('settings');
    });

    it('names no method while none is chosen', () => {
        const unchosen = { ...HELLO, body: { url: 'h', grpc: { message: '{}' } } };
        const documents = brunoCodec.documentsOf({
            ...WORKSPACE,
            collections: [{ ...MASCOTAS, folders: [], items: [unchosen] }],
        });
        const call = documents.find(({ path }) => path.endsWith('saludar.yml'));

        expect(call?.document['grpc']).toEqual({ url: 'h', message: '{}', auth: 'inherit' });
    });

    it('comes back with its address, method, message and metadata', async () => {
        const files = brunoCodec
            .documentsOf(WORKSPACE)
            .map((file) => ({ path: file.path, text: brunoCodec.textOf(file.document) }));
        const { resources } = await readFiles(files);
        const calls = resources.filter((each) => each.place === 'item' && each.name === 'saludar');

        expect(calls).toHaveLength(1);
        expect(calls[0]).toMatchObject({
            fields: {
                url: 'grpcs://{{host}}',
                headers: [{ key: 'x-trace', value: '{{trace}}', enabled: true }],
                body: {
                    type: 'grpc',
                    method: 'helloworld.Greeter/SayHello',
                    message: '{"name":"{{who}}"}',
                },
            },
        });
    });

    it('is read from a .bru file, its first message taken and the rest said', async () => {
        const text = [
            'meta {\n  name: saludar\n  type: grpc\n  seq: 1\n}',
            'grpc {\n  url: {{host}}\n  method: /helloworld.Greeter/SayHello\n  body: grpc\n}',
            'metadata {\n  x-trace: 1\n}',
            "body:grpc {\n  name: uno\n  content: '''\n    {\"name\":\"a\"}\n  '''\n}",
            "body:grpc {\n  name: dos\n  content: '''\n    {\"name\":\"b\"}\n  '''\n}",
        ].join('\n\n');
        const { resources } = await readFiles([
            { path: 'bruno.json', text: '{"version":"1","name":"T","type":"collection"}' },
            { path: 'saludar.bru', text: `${text}\n` },
        ]);
        const call = resources.find((each) => each.place === 'item');

        expect(call).toMatchObject({
            name: 'saludar',
            fields: {
                url: '{{host}}',
                headers: [{ key: 'x-trace', value: '1', enabled: true }],
                body: {
                    type: 'grpc',
                    method: 'helloworld.Greeter/SayHello',
                    message: '{"name":"a"}',
                },
            },
        });
    });
});
