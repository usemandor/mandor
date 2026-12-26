import { describe, expect, it } from 'vitest';

import { createSocketIoMessageItem } from '../../src/index.js';
import { socketIoMessageItemBody } from '../../src/message/socketio-message-item-body.js';

describe('socketIoMessageItemBody', () => {
    it('writes the event and the acknowledgement beside what every message writes', () => {
        const message = {
            ...createSocketIoMessageItem({ name: 'Join', event: 'room:join', payload: '{}' }),
            expectAck: { enabled: true, timeoutMs: 500 },
        };

        expect(socketIoMessageItemBody(message)).toEqual({
            event: 'room:join',
            payload: '{}',
            payloadType: 'json',
            expectAck: { enabled: true, timeoutMs: 500 },
        });
    });

    it.each(['', 'room:join'])('takes the event off the file when it is %j', (event) => {
        const body = socketIoMessageItemBody({
            name: 'room:join',
            event,
            payload: '',
            payloadType: 'json',
        });

        expect(Object.keys(body)).toContain('event');
        expect(body['event']).toBeUndefined();
    });
});
