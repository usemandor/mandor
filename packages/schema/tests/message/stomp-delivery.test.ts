import { describe, expect, it } from 'vitest';

import { stompDeliveryOf } from '../../src/index.js';

describe('what a STOMP broker is handed with a message', () => {
    it('declares the content type of the payload and asks for a receipt', () => {
        expect(stompDeliveryOf({ payloadType: 'json' })).toEqual({
            receipt: true,
            properties: { contentType: 'application/json' },
        });
    });

    it('leaves the receipt out only when it was turned off', () => {
        expect(stompDeliveryOf({ payloadType: 'text', receipt: false }).receipt).toBe(false);
        expect(stompDeliveryOf({ payloadType: 'text', receipt: true }).receipt).toBe(true);
    });

    /** STOMP reads the first of a header repeated, so ours would hide the one written. */
    it('lets a content type the person wrote take the place of its own', () => {
        const headers = [{ key: 'content-type', value: 'application/xml', enabled: true }];

        expect(stompDeliveryOf({ payloadType: 'json', headers })).toEqual({
            headers,
            properties: {},
            receipt: true,
        });
    });

    /** Header names keep their case: any other spelling is a header of the person's own. */
    it('keeps its content type beside a header only spelled like it', () => {
        for (const key of ['Content-Type', ' content-type ']) {
            const headers = [{ key, value: 'application/xml', enabled: true }];

            expect(stompDeliveryOf({ payloadType: 'json', headers }).properties).toEqual({
                contentType: 'application/json',
            });
        }
    });

    it('keeps its content type when the written one is off', () => {
        const headers = [{ key: 'content-type', value: 'application/xml', enabled: false }];

        expect(stompDeliveryOf({ payloadType: 'binary', headers })).toEqual({
            headers,
            properties: { contentType: 'application/octet-stream' },
            receipt: true,
        });
    });
});
