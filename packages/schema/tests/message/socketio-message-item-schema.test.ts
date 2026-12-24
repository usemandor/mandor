import { describe, expect, it } from 'vitest';

import type { SocketIoMessageItem } from '../../src/message/socketio-message-item.js';
import { socketIoMessageItemSchema } from '../../src/message/socketio-message-item-schema.js';

describe('socketIoMessageItemSchema', () => {
    it('reads a message with everything it can say', () => {
        const message: SocketIoMessageItem = {
            name: 'Join the room',
            event: '{{area}}:join',
            payload: '{"id":1}',
            description: 'Sent on entering',
            payloadType: 'text',
            schema: '{}',
            expectAck: { enabled: true, timeoutMs: 5000 },
        };

        expect(socketIoMessageItemSchema.parse(message)).toEqual(message);
    });

    it('refuses an event made of whitespace only', () => {
        expect(socketIoMessageItemSchema.safeParse({ name: 'x', event: '  ' }).success).toBe(false);
    });

    it('refuses an ack timeout that is zero, fractional or longer than an hour', () => {
        const withTimeout = (timeoutMs: number): boolean =>
            socketIoMessageItemSchema.safeParse({
                name: 'x',
                expectAck: { enabled: true, timeoutMs },
            }).success;

        expect(withTimeout(0)).toBe(false);
        expect(withTimeout(1.5)).toBe(false);
        expect(withTimeout(3_600_001)).toBe(false);
        expect(withTimeout(3_600_000)).toBe(true);
    });
});
