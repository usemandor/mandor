import { describe, expect, it } from 'vitest';

import { eventOfMessage, ownEventOf } from '../../src/message/event-of-message.js';

describe('eventOfMessage', () => {
    it('emits the message as its own event', () => {
        expect(eventOfMessage({ name: 'Join the room', event: 'room:join' })).toBe('room:join');
    });

    it.each([undefined, '', '   '])('falls back to the name when the event is %j', (event) => {
        expect(eventOfMessage({ name: 'room:join', event })).toBe('room:join');
    });
});

describe('ownEventOf', () => {
    it('keeps only an event that says something the name does not', () => {
        expect(ownEventOf({ name: 'Join', event: '{{room}}:join' })).toBe('{{room}}:join');
        expect(ownEventOf({ name: 'room:join', event: 'room:join' })).toBeUndefined();
        expect(ownEventOf({ name: 'Join', event: '  ' })).toBeUndefined();
        expect(ownEventOf({ name: 'Join' })).toBeUndefined();
    });
});
