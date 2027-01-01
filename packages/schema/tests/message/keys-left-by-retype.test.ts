import { describe, expect, it } from 'vitest';

import { keysLeftByRetype } from '../../src/message/keys-left-by-retype.js';

describe('the keys a change of message type leaves behind', () => {
    it('drops the channel of a message that becomes a Socket.IO one', () => {
        expect(keysLeftByRetype('message', 'socketio')).toEqual(['channel']);
    });

    it('drops the event and the wait of one that stops being Socket.IO', () => {
        expect(keysLeftByRetype('socketio', 'message')).toEqual(['event', 'expectAck']);
    });

    it('drops the method of one that stops being gRPC', () => {
        expect(keysLeftByRetype('grpc-message', 'message')).toEqual(['method']);
    });

    it('drops nothing when the type is the same, or is no type of message', () => {
        expect(keysLeftByRetype('message', 'message')).toEqual([]);
        expect(keysLeftByRetype('message', 'request')).toEqual([]);
        expect(keysLeftByRetype('request', 'message')).toEqual([]);
    });
});
