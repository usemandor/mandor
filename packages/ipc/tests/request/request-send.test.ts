import { describe, expect, it } from 'vitest';

import { requestSendRequestSchema, requestSendResultSchema } from '../../src/index.js';

const SEND_ID = '5b3c9b0e-6f0b-4b6a-9c1e-0c9c4f2d7a11';

const send = {
    sendId: SEND_ID,
    workspaceId: 'payments',
    itemPath: 'orders/create',
    environmentId: 'staging',
    request: { kind: 'request', name: 'create order', url: '{{baseUrl}}/orders', method: 'POST' },
};

describe('the request of request:send', () => {
    it('takes the request as it is on screen, templates included', () => {
        const parsed = requestSendRequestSchema.parse(send);

        expect(parsed.request.url).toBe('{{baseUrl}}/orders');
        expect(parsed.sendId).toBe(SEND_ID);
    });

    it('takes a GraphQL request by its kind, operation and all', () => {
        const graphql = { query: 'query Hero { hero { name } }', variables: '{}' };
        const parsed = requestSendRequestSchema.parse({
            ...send,
            request: { kind: 'graphql', name: 'hero', url: '{{baseUrl}}/graphql', graphql },
        });

        expect(parsed.request).toMatchObject({ kind: 'graphql', graphql });
    });

    /** The kind says how the request leaves: main never guesses it from the fields. */
    it('refuses a request that does not say its kind', () => {
        const request = { name: 'create order', url: '{{baseUrl}}/orders', method: 'POST' };

        expect(requestSendRequestSchema.safeParse({ ...send, request }).success).toBe(false);
    });

    it('takes a send that skips its scripts, and only a yes or a no for it', () => {
        expect(requestSendRequestSchema.parse({ ...send, skipScripts: true }).skipScripts).toBe(
            true,
        );
        expect(requestSendRequestSchema.parse(send).skipScripts).toBeUndefined();
        expect(requestSendRequestSchema.safeParse({ ...send, skipScripts: 'yes' }).success).toBe(
            false,
        );
    });

    it('takes no environment at all', () => {
        expect(requestSendRequestSchema.parse({ ...send, environmentId: null }).environmentId).toBe(
            null,
        );
    });

    it('refuses a send id that is not a uuid', () => {
        expect(requestSendRequestSchema.safeParse({ ...send, sendId: 'one' }).success).toBe(false);
    });

    it('refuses an item path that climbs out of the collection', () => {
        expect(requestSendRequestSchema.safeParse({ ...send, itemPath: '../x' }).success).toBe(
            false,
        );
    });

    it('refuses what it does not know: the resolved url never comes from the renderer', () => {
        expect(
            requestSendRequestSchema.safeParse({ ...send, resolvedUrl: 'http://x' }).success,
        ).toBe(false);
    });
});

describe('the answer of request:send', () => {
    it('is a failure the interface can name by its code', () => {
        const answer = { ok: false, error: { code: 'request-timeout', message: 'slow' } };

        expect(requestSendResultSchema.parse(answer)).toEqual(answer);
    });

    it('brings what arrived of a response beside the failure, and nothing unknown', () => {
        const response = {
            status: 200,
            statusText: 'OK',
            httpVersion: '1.1',
            headers: [],
            body: null,
            sizes: { transferredBytes: 0, bodyBytes: 0, decoded: true },
            timings: {
                dnsMs: 0,
                connectMs: 0,
                tlsMs: 0,
                firstByteMs: 1,
                totalMs: 2,
                viaProxy: false,
            },
            redirects: [],
            cookies: [],
            incomplete: true,
        };
        const answer = { ok: false, error: { code: 'request-closed', message: 'cut' }, response };

        expect(requestSendResultSchema.parse(answer)).toEqual(answer);
        expect(requestSendResultSchema.safeParse({ ...answer, more: 1 }).success).toBe(false);
    });
});
