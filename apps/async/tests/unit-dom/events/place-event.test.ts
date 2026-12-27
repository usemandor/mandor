import { beforeEach, describe, expect, it } from 'vitest';

import type { MessageKind } from '../../../src/renderer/composer/composed-kind.js';
import { EVENT_KINDS } from '../../../src/renderer/events/event-kinds.js';
import { placeEvent } from '../../../src/renderer/events/place-event.js';

const KINDS: readonly MessageKind[] = ['message', 'socketio'];
const SALUDO = { name: 'Saludo', resource: 'mandor://local/events/item/saludo' };

function held(kind: MessageKind) {
    return EVENT_KINDS[kind].store.getState().byConnection['alpha'];
}

beforeEach(() => {
    for (const kind of KINDS) {
        EVENT_KINDS[kind].store.getState().reset();
    }
});

describe('mounting on a connection the message read from a file (place-event)', () => {
    it('puts a WebSocket message as the file has it, with nothing left to save', () => {
        placeEvent('message', 'alpha', SALUDO, {
            kind: 'message',
            name: 'saludo',
            payload: 'hola',
            payloadType: 'text',
        });

        expect(held('message')).toMatchObject({
            dirty: false,
            eventName: 'Saludo',
            eventResource: SALUDO.resource,
            payload: 'hola',
            payloadType: 'text',
        });
        expect(held('socketio')).toBeUndefined();
    });

    it('puts a Socket.IO message with its event and its wait for an answer', () => {
        placeEvent('socketio', 'alpha', SALUDO, {
            event: 'chat:message',
            expectAck: { enabled: true, timeoutMs: 500 },
            kind: 'socketio',
            name: 'saludo',
            payload: '{}',
        });

        expect(held('socketio')).toMatchObject({
            dirty: false,
            event: 'chat:message',
            expectAck: { enabled: true, timeoutMs: 500 },
            payload: '{}',
        });
        expect(held('message')).toBeUndefined();
    });

    it.each(KINDS)('keeps the %s it has when the file holds something else', (kind) => {
        EVENT_KINDS[kind].store.getState().select('alpha', {
            event: '',
            eventName: 'Saludo',
            eventResource: SALUDO.resource,
            payload: 'antes',
            payloadType: 'text',
            schema: '',
        });
        const before = held(kind);
        const placed = placeEvent(kind, 'alpha', SALUDO, {
            graphql: { query: '{ a }', variables: '' },
            kind: 'operation',
            name: 'saludo',
        });

        expect(placed).toBe(false);
        expect(held(kind)).toBe(before);
    });
});
