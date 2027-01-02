import { describe, expect, it } from 'vitest';

import type { ActivityRecord } from '@mandor/ipc';

import { messageSearchText } from '../../../src/renderer/activity/lib/message-search-text.js';

describe('the text a frame carries to the search', () => {
    it('joins the named event and the whole payload', () => {
        const record: ActivityRecord = {
            at: 1,
            data: '{"orderId":"a-1"}',
            direction: 'out',
            event: 'order.created',
        };

        expect(messageSearchText(record)).toBe('order.created {"orderId":"a-1"}');
    });

    it('carries the id of an event of a stream, so it can be looked up', () => {
        const record: ActivityRecord = {
            at: 1,
            data: 'tick',
            direction: 'in',
            event: 'price',
            eventId: '42',
        };

        expect(messageSearchText(record)).toBe('price 42 tick');
    });

    it('says the payload alone when the frame came over a transport with no names', () => {
        const record: ActivityRecord = { at: 1, data: 'plain frame', direction: 'in' };

        expect(messageSearchText(record)).toBe('plain frame');
    });

    /** The base64 of bytes is not what arrived: reading a protocol by it finds nothing true. */
    it('carries the name alone for a frame that was never text', () => {
        const record: ActivityRecord = {
            at: 1,
            binary: true,
            data: 'AAECAw==',
            direction: 'in',
            event: 'order.created',
        };

        expect(messageSearchText(record)).toBe('order.created');
    });

    it('finds a call by its method and by how it ended', () => {
        const text = messageSearchText({
            at: 1,
            data: '',
            direction: 'in',
            grpc: {
                callId: 'c1',
                frame: 'end',
                method: 'shop.Orders/Watch',
                status: { code: 5, name: 'NOT_FOUND', message: 'no order', source: 'server' },
            },
        });

        expect(text).toBe('shop.Orders/Watch NOT_FOUND (5) no order');
    });

    /** The row signs the frame with it, so it is a word the reader sees and looks for. */
    it('finds a frame by the name of the item it was written in', () => {
        const text = messageSearchText({
            at: 1,
            data: '{"id":1}',
            direction: 'out',
            origin: 'Crear pedido',
        });

        expect(text).toBe('Crear pedido {"id":1}');
    });

    it('finds a message of a broker by what travels beside its payload', () => {
        const text = messageSearchText({
            at: 1,
            binary: true,
            data: 'AAECAw==',
            direction: 'in',
            event: 'planta/1',
            properties: {
                correlationData: 'cGVkaWRvLTc=',
                userProperties: [['origen', 'sensor']],
                headers: [['tenant', 'norte']],
            },
            reason: 'Quota exceeded',
        });

        expect(text).toBe('planta/1 pedido-7 origen: sensor tenant: norte Quota exceeded');
    });
});
