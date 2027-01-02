import type { CollectionItem } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import { operationOfItem } from '../../src/workspace/operation-of-item.js';
import { stompSendOf } from '../../src/workspace/stomp-send-of-item.js';

function item(kind: string, body: Record<string, unknown>): CollectionItem {
    return { kind, name: 'orden', tags: [], body };
}

describe('how a STOMP message is sent', () => {
    it('is said by its headers and whether it asks for a receipt', () => {
        const headers = [{ key: 'persistent', value: 'true', enabled: true }];
        const held = item('stomp', { destination: '/queue/a', receipt: false, headers });

        expect(stompSendOf(held)).toEqual({ receipt: false, headers });
        expect(operationOfItem(held, 'a', '', undefined)).toMatchObject({
            stomp: { receipt: false, headers },
        });
    });

    it('says a message nobody gave a destination', () => {
        expect(stompSendOf(item('stomp', {}))).toEqual({ isDestinationless: true });
    });

    it('says nothing of another kind of item', () => {
        expect(stompSendOf(item('message', { channel: 'a' }))).toBeUndefined();
    });
});
