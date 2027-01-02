import { describe, expect, it } from 'vitest';

import { FormatError, type CollectionItem } from '../../src/index.js';
import { createStompMessageItem } from '../../src/message/create-stomp-message-item.js';
import { parseStompMessageItem } from '../../src/message/parse-stomp-message-item.js';
import { stompMessageItemBody } from '../../src/message/stomp-message-item-body.js';
import { STOMP_MESSAGE_ITEM_KIND } from '../../src/message/stomp-message-item-kind.js';
import { stompMessageItemSchema } from '../../src/message/stomp-message-item-schema.js';
import type { StompMessageItem } from '../../src/message/stomp-message-item.js';

const FULL: StompMessageItem = {
    name: 'Order',
    destination: '/queue/orders',
    receipt: false,
    headers: [{ enabled: true, key: 'persistent', value: 'true' }],
    payload: '{"id":1}',
    payloadType: 'json',
};

function itemOf(body: Record<string, unknown>): CollectionItem {
    return { kind: STOMP_MESSAGE_ITEM_KIND, name: 'Order', tags: [], body };
}

describe('the STOMP message', () => {
    it('is made out of nothing but a name', () => {
        expect(createStompMessageItem({ name: 'Order' })).toEqual({
            name: 'Order',
            payload: '',
            payloadType: 'json',
            schema: '',
        });
    });

    it('comes back from its item as it was written', () => {
        expect(parseStompMessageItem(itemOf(stompMessageItemBody(FULL)))).toEqual({
            ...FULL,
            schema: '',
        });
    });

    it('writes the receipt only when it is switched off, and no blank destination', () => {
        const body = stompMessageItemBody({
            name: 'Order',
            destination: ' ',
            receipt: true,
            payload: '',
            payloadType: 'text',
        });

        expect(body['destination']).toBeUndefined();
        expect(body['receipt']).toBeUndefined();
    });

    it.each([{ destination: '  ' }, { receipt: 'yes' }, { headers: 'none' }])(
        'refuses %j',
        (wrong) => {
            expect(stompMessageItemSchema.safeParse({ ...FULL, ...wrong }).success).toBe(false);
            expect(() => parseStompMessageItem(itemOf({ ...FULL, ...wrong }))).toThrow(FormatError);
        },
    );
});
