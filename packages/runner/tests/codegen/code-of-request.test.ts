import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
    createRequestItem,
    createSendableItem,
    GRAPHQL_REQUEST_ITEM_KIND,
    REQUEST_ITEM_KIND,
    type RequestItem,
    type SendableItem,
    type SnippetTarget,
} from '@mandor/schema';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { codeOfRequest } from '../../src/codegen/code-of-request.js';

let root: string;

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'mandor-code-of-'));
});

afterEach(() => rm(root, { recursive: true, maxRetries: 10, force: true }));

function code(fields: Partial<RequestItem>) {
    return codeOf({
        ...createRequestItem({ name: 'x' }),
        ...fields,
        kind: REQUEST_ITEM_KIND,
    });
}

function codeOf(request: SendableItem, target: SnippetTarget = 'curl') {
    return codeOfRequest(
        { root, repo: 'local', readSecret: () => Promise.resolve(null) },
        {
            workspaceId: 'shop',
            environmentId: null,
            itemPath: null,
            request,
            target,
        },
        { values: () => ({ host: 'https://api.example.com' }) },
    );
}

describe('the code of a request', () => {
    it('writes it as a send would, with what scripts set before', async () => {
        const result = await code({
            url: '{{host}}/orders',
            headers: [{ key: 'X-A', value: '{{nobody}}', enabled: true }],
        });

        expect(result).toMatchObject({ ok: true, value: { leftOutFile: null, leftOutAuth: null } });
        expect(result.ok && result.value.code).toContain('https://api.example.com/orders');
        expect(result.ok && result.value.code).toContain('X-A: {{nobody}}');
    });

    it('refuses what a send would refuse, without throwing', async () => {
        await expect(code({ url: 'not a url' })).resolves.toMatchObject({ ok: false });
    });

    it('writes a gRPC call as grpcurl, its address and message resolved', async () => {
        const blank = createSendableItem({ kind: 'grpc', name: 'x' });
        const result = await codeOf(
            {
                ...blank,
                url: 'localhost:50051',
                grpc: { method: 'a.B/C', message: '{"host": "{{host}}"}' },
            } as SendableItem,
            'grpcurl',
        );
        const written = result.ok ? result.value.code : '';

        expect(written).toContain('-plaintext');
        expect(written).toContain('{"host":"https://api.example.com"}');
        expect(written).toContain("'localhost:50051' 'a.B/C'");
    });

    /** The payload is built while the code is written, past the resolving: it still answers. */
    it('refuses a GraphQL subscription, which no send over HTTP carries, by its own code', async () => {
        const blank = createSendableItem({ kind: GRAPHQL_REQUEST_ITEM_KIND, name: 'x' });
        const result = await codeOf({
            ...blank,
            url: '{{host}}/graphql',
            graphql: { query: 'subscription { orders { id } }', variables: '' },
        } as SendableItem);

        expect(result).toMatchObject({
            ok: false,
            error: { code: 'graphql-subscription-over-http' },
        });
    });
});
