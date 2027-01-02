import { describe, expect, it } from 'vitest';

import { readV4 } from '../../../src/insomnia/document/read-v4.js';
import { readV5 } from '../../../src/insomnia/document/read-v5.js';
import type { InsomniaRequest } from '../../../src/insomnia/document/insomnia-tree.js';
import { documentsOf } from '../../../src/insomnia/export/documents-of.js';
import { requestResourceOf } from '../../../src/insomnia/import/request-resource.js';
import { MASCOTAS, SYNC_WORKSPACE } from '../support/sample-workspace.js';

const CALL = {
    url: 'grpcs://{{host}}',
    headers: [{ key: 'x-trace', value: '{{trace}}', enabled: true }],
    body: { type: 'grpc', method: 'helloworld.Greeter/SayHello', message: '{"name":"a"}' },
};

describe('a gRPC request through the file of Insomnia', () => {
    it('comes back with its address, method, message and metadata', () => {
        const hello = {
            kind: 'grpc',
            name: 'saludar',
            tags: [],
            body: {
                url: CALL.url,
                headers: CALL.headers,
                grpc: { method: CALL.body.method, message: CALL.body.message },
            },
        };
        const [file] = documentsOf({
            ...SYNC_WORKSPACE,
            collections: [{ ...MASCOTAS, folders: [], items: [hello] }],
        });
        const [document] = readV5(file?.document);
        const [call] = document?.children ?? [];

        expect(call).toMatchObject({ kind: 'request', name: 'saludar' });

        const resource = requestResourceOf(call as InsomniaRequest, 'workspace:wrk', 'saludar');

        expect(resource.degradations).toEqual([]);
        expect(resource.fields).toMatchObject(CALL);
    });

    it('names no method while none is chosen', () => {
        const unchosen = {
            kind: 'grpc',
            name: 'saludar',
            tags: [],
            body: { url: 'h', grpc: { message: '{}' } },
        };
        const [file] = documentsOf({
            ...SYNC_WORKSPACE,
            collections: [{ ...MASCOTAS, folders: [], items: [unchosen] }],
        });
        const [document] = readV5(file?.document);
        const [call] = document?.children ?? [];
        const resource = requestResourceOf(call as InsomniaRequest, 'workspace:wrk', 'saludar');

        expect(JSON.stringify(file?.document)).not.toContain('protoMethodName');
        expect(resource.fields).toMatchObject({ body: { type: 'grpc', method: '' } });
    });

    it('is read from an export of version 4', () => {
        const [document] = readV4({
            _type: 'export',
            __export_format: 4,
            resources: [
                { _type: 'workspace', _id: 'wrk_1', parentId: null, name: 'W' },
                {
                    _type: 'grpc_request',
                    _id: 'greq_1',
                    parentId: 'wrk_1',
                    name: 'saludar',
                    url: CALL.url,
                    protoMethodName: `/${CALL.body.method}`,
                    metadata: [{ name: 'x-trace', value: '{{trace}}' }],
                    body: { text: CALL.body.message },
                },
            ],
        });
        const [call] = document?.children ?? [];
        const resource = requestResourceOf(call as InsomniaRequest, 'workspace:wrk', 'saludar');

        expect(resource.fields).toMatchObject(CALL);
    });
});
