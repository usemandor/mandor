import { describe, expect, it } from 'vitest';

import { FormatError } from '../../src/index.js';
import { createSocketIoMessageItem } from '../../src/message/create-socketio-message-item.js';

describe('createSocketIoMessageItem', () => {
    it('makes an empty json message out of nothing but a name', () => {
        expect(createSocketIoMessageItem({ name: 'room:join' })).toEqual({
            name: 'room:join',
            payload: '',
            payloadType: 'json',
            schema: '',
        });
    });

    it('keeps an event of its own and drops one that repeats the name or says nothing', () => {
        expect(createSocketIoMessageItem({ name: 'Join', event: 'room:join' }).event).toBe(
            'room:join',
        );
        expect(createSocketIoMessageItem({ name: 'Join', event: 'Join' }).event).toBeUndefined();
        expect(createSocketIoMessageItem({ name: 'Join', event: ' ' }).event).toBeUndefined();
    });

    it('rejects a name that is only whitespace', () => {
        expect(() => createSocketIoMessageItem({ name: '   ' })).toThrow(FormatError);
    });
});
