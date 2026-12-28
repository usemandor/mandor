import { rm } from 'node:fs/promises';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { GraphqlPayloadError } from '@mandor/graphql';
import { GRAPHQL_RESPONSE_ACCEPT } from '@mandor/schema';
import { sendReasonOf } from '@mandor/transport-sync';

import { failureOfSend } from '../../src/request/failure-of-send.js';
import { requestBodyBytes } from '../../src/request/request-body-bytes.js';
import { resolveRequest } from '../../src/request/resolve-request.js';
import { direct, placeOf, repoWithEnvironment, sendInput } from './support/resolve-fixture.js';
import { heldOf } from './support/streamed.js';

let root: string;

beforeEach(async () => {
    root = await repoWithEnvironment();
});

afterEach(async () => {
    await rm(root, { recursive: true, maxRetries: 10, force: true });
});

describe('resolving a graphql body', () => {
    it('resolves the variables and leaves the query as written: `{{` in it is GraphQL, not ours', async () => {
        const result = await resolveRequest(
            placeOf(root),
            sendInput({
                url: 'http://a.test/graphql',
                body: {
                    type: 'graphql',
                    query: 'query A($id: ID!) { user(id: $id) { name(prefix: "{{literal}}") } }',
                    variables: '{ "page": {{page}} }',
                    operationName: 'A',
                },
            }),
            direct(),
        );

        expect(result).toMatchObject({
            ok: true,
            value: {
                body: {
                    type: 'graphql',
                    query: 'query A($id: ID!) { user(id: $id) { name(prefix: "{{literal}}") } }',
                    variables: '{ "page": 2 }',
                    operationName: 'A',
                },
            },
        });
    });

    it('leaves a variable nobody defined as the text it was written, like every other text', async () => {
        const result = await resolveRequest(
            placeOf(root),
            sendInput({
                url: 'http://a.test/graphql',
                body: { type: 'graphql', query: '{ a }', variables: '{ "x": "{{nope}}" }' },
            }),
            direct(),
        );

        expect(result).toMatchObject({ ok: true });
        expect(JSON.stringify(result)).toContain('nope');
    });
});

describe('the bytes of a graphql body', () => {
    it('is a JSON post with the content type the user did not write', async () => {
        const sent = await requestBodyBytes(
            { itemPath: null, root, workspaceId: 'w1' },
            { type: 'graphql', query: '{ a }', variables: '{"id":1}', operationName: undefined },
            [],
        );

        expect(JSON.parse(new TextDecoder().decode(heldOf(sent.bytes)))).toEqual({
            query: '{ a }',
            variables: { id: 1 },
        });
        expect(sent.headers).toEqual([
            ['content-type', 'application/json'],
            ['accept', GRAPHQL_RESPONSE_ACCEPT],
        ]);
    });

    it('keeps the content type the user wrote', async () => {
        const sent = await requestBodyBytes(
            { itemPath: null, root, workspaceId: 'w1' },
            { type: 'graphql', query: '{ a }', variables: '' },
            [['Content-Type', 'application/graphql-response+json']],
        );

        expect(sent.headers).toEqual([
            ['Content-Type', 'application/graphql-response+json'],
            ['accept', GRAPHQL_RESPONSE_ACCEPT],
        ]);
    });

    it('does not send a subscription: the bytes are never made', async () => {
        const send = requestBodyBytes(
            { itemPath: null, root, workspaceId: 'w1' },
            { type: 'graphql', query: 'subscription { t }', variables: '' },
            [],
        );

        await expect(send).rejects.toBeInstanceOf(GraphqlPayloadError);
    });
});

describe('the code a graphql body that cannot be sent crosses the bridge with', () => {
    it.each([
        ['variables', 'graphql-variables-invalid'],
        ['subscription', 'graphql-subscription-over-http'],
        ['syntax', 'graphql-query-syntax'],
    ] as const)('names `%s` by its own code, %s', (reason, code) => {
        expect(
            failureOfSend(new GraphqlPayloadError(reason, 'boom'), sendReasonOf, { writes: false }),
        ).toEqual({
            ok: false,
            error: { code, message: 'boom' },
        });
    });
});
