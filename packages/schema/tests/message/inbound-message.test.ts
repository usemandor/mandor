import { describe, expect, it } from 'vitest';

import {
    INBOUND_ADDRESS,
    inboundAddressOf,
    inboundCandidates,
    judgeableFrame,
} from '../../src/message/inbound-message.js';

describe('which message judges a frame that came in', () => {
    it('judges only what came in and reads as a JSON object', () => {
        expect(judgeableFrame({ direction: 'in', data: '{}' })).toBe(true);
        expect(judgeableFrame({ direction: 'out', data: '{}' })).toBe(false);
        expect(judgeableFrame({ direction: 'in', data: 'pong' })).toBe(false);
    });

    it('asks by the event the transport named, else by the channel the payload names', () => {
        expect(inboundAddressOf({ direction: 'in', data: '{"event":"a"}', event: 'b' })).toEqual({
            kind: 'socketio',
            channel: 'b',
        });
        expect(inboundAddressOf({ direction: 'in', data: '{"event":"a"}' })).toEqual({
            kind: 'message',
            channel: 'a',
        });
        expect(inboundAddressOf({ direction: 'in', data: '{}' })).toBeNull();
    });

    it('knows a message by its channel, and a Socket.IO one by its event or its name', () => {
        expect(INBOUND_ADDRESS.message({ name: 'Paid', channel: 'orders.paid' })).toBe(
            'orders.paid',
        );
        expect(INBOUND_ADDRESS.socketio({ name: 'order:paid' })).toBe('order:paid');
        expect(INBOUND_ADDRESS.socketio({ name: 'Paid', event: 'order:paid' })).toBe('order:paid');
    });

    it('asks first the messages of the kind the server sends, keeping the rest in order', () => {
        const item = (path: string, itemKind: string, direction?: 'incoming') => ({
            kind: 'item' as const,
            itemKind,
            name: path,
            path,
            tags: [],
            ...(direction === undefined ? {} : { direction }),
        });
        const nodes = [
            item('one', 'message'),
            item('two', 'socketio', 'incoming'),
            {
                kind: 'folder' as const,
                name: 'orders',
                path: 'orders',
                children: [item('three', 'message', 'incoming'), item('four', 'message')],
            },
        ];

        expect(inboundCandidates(nodes, 'message').map(({ path }) => path)).toEqual([
            'three',
            'one',
            'four',
        ]);
    });
});
