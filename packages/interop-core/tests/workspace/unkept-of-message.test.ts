import { type CollectionItem, MESSAGE_ITEM_KIND, SOCKETIO_MESSAGE_ITEM_KIND } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import type { OutlineLoss } from '../../src/workspace/outline-kind.js';
import { messageLossesOf, socketIoLossesOf } from '../../src/workspace/unkept-of-message.js';
import type { UnkeptLevels } from '../../src/workspace/unkept-parts.js';

type Unkept = NonNullable<UnkeptLevels['message']>;

function itemOf(kind: string, body: Record<string, unknown>): CollectionItem {
    return { kind, name: 'Saluda', tags: [], body };
}

function levels(message: Unkept): UnkeptLevels {
    return { collection: {}, folder: {}, message };
}

function isLoss(loss: OutlineLoss | undefined): loss is OutlineLoss {
    return loss !== undefined;
}

function webSocket(body: Record<string, unknown>, message: Unkept): OutlineLoss[] {
    return messageLossesOf(itemOf(MESSAGE_ITEM_KIND, body), levels(message)).filter(isLoss);
}

function socketIo(body: Record<string, unknown>, message: Unkept): OutlineLoss[] {
    const item = itemOf(SOCKETIO_MESSAGE_ITEM_KIND, body);

    return socketIoLossesOf(item, levels(message)).filter(isLoss);
}

describe('what a format loses of a message of either transport', () => {
    it.each([
        ['WebSocket', webSocket],
        ['Socket.IO', socketIo],
    ])('%s: is where it ends up, and nothing when the format names nothing', (_, lossesOf) => {
        const byName = 'messagesInConnectionOfName';

        expect(lossesOf({ payload: 'a' }, { byName })).toEqual([byName]);
        expect(lossesOf({ description: 'a', schema: '{"type":' }, {})).toEqual([]);
    });

    it.each([
        ['WebSocket', webSocket],
        ['Socket.IO', socketIo],
    ])('%s: is its details, when it holds any', (_, lossesOf) => {
        const details = 'messageDetailsDropped';

        expect(lossesOf({ payload: 'a', description: '', schema: '' }, { details })).toEqual([]);
        expect(lossesOf({ description: 'a' }, { details })).toEqual([details]);
        expect(lossesOf({ schema: '{}' }, { details })).toEqual([details]);
        // What another app wrote where the text goes is no detail of this one.
        expect(lossesOf({ description: 7 }, { details })).toEqual([]);
    });

    it.each([
        ['WebSocket', webSocket],
        ['Socket.IO', socketIo],
    ])('%s: is a schema that does not read', (_, lossesOf) => {
        const schemaUnreadable = 'schemaUnreadable';

        expect(lossesOf({ schema: '{"type":' }, { schemaUnreadable })).toEqual([schemaUnreadable]);
        expect(lossesOf({ schema: '{"type":"object"}' }, { schemaUnreadable })).toEqual([]);
    });
});

describe('what a format that names a message by its address loses', () => {
    const named = 'messageNamedByAddress';

    it('is the name of one that travels on another channel', () => {
        expect(webSocket({ channel: 'pedidos' }, { named })).toEqual([named]);
        expect(webSocket({ channel: 'Saluda' }, { named })).toEqual([]);
        expect(webSocket({ payload: 'a' }, { named })).toEqual([]);
    });

    it('is the name of one emitted as another event', () => {
        expect(socketIo({ event: 'saludar' }, { named })).toEqual([named]);
        expect(socketIo({ event: 'Saluda' }, { named })).toEqual([]);
        expect(socketIo({ payload: 'a' }, { named })).toEqual([]);
    });
});

describe('what a format loses of a message that waits for an answer', () => {
    const expectAck = { enabled: false, timeoutMs: 1 };

    it('is the acknowledgement of a Socket.IO one, a detail as well', () => {
        const acknowledgement = 'acknowledgementDropped';
        const details = 'messageDetailsDropped';

        expect(socketIo({ expectAck }, { acknowledgement, details })).toEqual([
            details,
            acknowledgement,
        ]);
        expect(socketIo({ event: 'a' }, { acknowledgement })).toEqual([]);
        expect(webSocket({ expectAck }, { acknowledgement, details })).toEqual([]);
    });
});
