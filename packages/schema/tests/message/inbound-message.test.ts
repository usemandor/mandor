import { describe, expect, it } from 'vitest';

import {
    INBOUND_ADDRESS,
    inboundAddressOf,
    inboundCandidates,
    judgeableFrame,
    judgedPayload,
} from '../../src/message/inbound-message.js';

describe('which message judges a frame that came in', () => {
    it('judges only what came in and reads as a JSON object', () => {
        expect(judgeableFrame({ direction: 'in', data: '{}' })).toBe(true);
        expect(judgeableFrame({ direction: 'out', data: '{}' })).toBe(false);
        expect(judgeableFrame({ direction: 'in', data: 'pong' })).toBe(false);
    });

    it('judges a frame of any size, unless the view says how much it can wait for', () => {
        const data = `{"event":"a","pad":"${'x'.repeat(200 * 1024)}"}`;

        expect(judgeableFrame({ direction: 'in', data })).toBe(true);
        expect(judgeableFrame({ direction: 'in', data }, data.length)).toBe(true);
        expect(judgeableFrame({ direction: 'in', data }, data.length - 1)).toBe(false);
        expect(inboundAddressOf({ direction: 'in', data })).toEqual({
            kind: 'message',
            channel: 'a',
        });
    });

    it.each(['[1,2]', '7', 'hola', 'null'])(
        'judges %s when it is what a named event carried',
        (data) => {
            expect(judgeableFrame({ direction: 'in', data, event: 'news' })).toBe(true);
            expect(judgeableFrame({ direction: 'in', data })).toBe(false);
        },
    );

    it.each([
        ['an answer to an emission', { data: '[1]', replyTo: 'ack-1' }],
        ['bytes', { data: 'AQI=', binary: true }],
        ['an event with no argument', { data: '', args: 0 }],
    ])('leaves %s alone', (_case, frame) => {
        expect(judgeableFrame({ direction: 'in', event: 'news', ...frame })).toBe(false);
    });

    it.each([
        ['a string', { data: 'hola' }, '"hola"'],
        ['a string that reads as a number', { data: '5', asString: true }, '"5"'],
        ['a number', { data: '5' }, '5'],
        ['an object', { data: '{"a":1}' }, '{"a":1}'],
        ['several arguments', { data: '["a",1]', args: 2 }, '["a",1]'],
    ])('writes what an event carried as the JSON it was: %s', (_case, frame, judged) => {
        expect(judgedPayload({ direction: 'in', event: 'news', ...frame })).toBe(judged);
    });

    it('reads a frame that names no event as it came', () => {
        expect(judgedPayload({ direction: 'in', data: '{ nope' })).toBe('{ nope');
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
        expect(INBOUND_ADDRESS.mqtt({ name: 'Paid', topic: 'orders/paid' })).toBe('orders/paid');
        expect(INBOUND_ADDRESS.mqtt({ name: 'Paid' })).toBeUndefined();
        expect(INBOUND_ADDRESS.stomp({ name: 'Paid', destination: '/queue/paid' })).toBe(
            '/queue/paid',
        );
    });

    it('tells a broker name apart from an event by what else the frame carries', () => {
        const frame = { direction: 'in', data: '{}', event: 'a' };

        expect(inboundAddressOf({ ...frame, qos: 0 })?.kind).toBe('mqtt');
        expect(inboundAddressOf({ ...frame, properties: {} })?.kind).toBe('stomp');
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
