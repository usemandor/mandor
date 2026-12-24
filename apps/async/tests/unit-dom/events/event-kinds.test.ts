import { describe, expect, it } from 'vitest';

import { EVENT_KINDS, heldOf } from '../../../src/renderer/events/event-kinds.js';

const COMPOSED = {
    dirty: true,
    event: '',
    eventName: 'Saludo',
    eventResource: 'mandor://local/events/item/saludo',
    expectAck: { enabled: true, timeoutMs: 500 },
    payload: '',
    payloadType: 'json' as const,
    schema: '',
};

describe('what each kind of message takes from its file', () => {
    it('reads a Socket.IO message with the event of its own and the wait for an ack', () => {
        expect(
            heldOf('socketio', {
                kind: 'socketio',
                name: 'Saludo',
                event: 'chat:hello',
                payload: 'hola',
                payloadType: 'text',
            }),
        ).toEqual({
            event: 'chat:hello',
            expectAck: { enabled: false, timeoutMs: 10_000 },
            payload: 'hola',
            payloadType: 'text',
            schema: '',
        });
    });

    it('reads a WebSocket message with no event and no ack', () => {
        expect(heldOf('message', { kind: 'message', name: 'Saludo', payload: 'hola' })).toEqual({
            event: '',
            payload: 'hola',
            payloadType: 'json',
            schema: '',
        });
    });

    it.each(['message', 'socketio'] as const)('opens empty a %s it cannot read', (kind) => {
        const empty = EVENT_KINDS[kind].empty;

        expect(heldOf(kind, null)).toEqual(empty);
        expect(heldOf(kind, { kind: 'request', name: 'Saludo' })).toEqual(empty);
    });
});

describe('what each kind of message writes beside its payload', () => {
    it.each([
        ['an event of its own', 'chat:hello', 'chat:hello'],
        ['the name written as the event', 'Saludo', undefined],
        ['nothing in the field', '', undefined],
    ])('keeps %s', (_case, event, written) => {
        expect(EVENT_KINDS.socketio.address({ ...COMPOSED, event }, 'Saludo')).toEqual({
            event: written,
            expectAck: { enabled: true, timeoutMs: 500 },
        });
    });

    it('writes neither the event nor the ack into a WebSocket message', () => {
        expect(EVENT_KINDS.message.address({ ...COMPOSED, event: 'x' }, 'Saludo')).toEqual({});
    });
});
