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
            expectAck: undefined,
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

    it.each(['message', 'socketio'] as const)('takes nothing from what is no %s', (kind) => {
        expect(heldOf(kind, { kind: 'request', name: 'Saludo' })).toBeNull();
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

describe('what an MQTT message takes from its file and writes back', () => {
    it('reads the topic as the address and how the broker is to deliver it', () => {
        expect(
            heldOf('mqtt', {
                kind: 'mqtt',
                name: 'Saludo',
                topic: 'casa/luz',
                qos: 1,
                retain: true,
                payload: 'on',
                payloadType: 'text',
            }),
        ).toMatchObject({
            event: 'casa/luz',
            payload: 'on',
            publish: { qos: 1, retain: true, properties: undefined },
        });
    });

    it('leaves out of the file what says nothing', () => {
        const publish = { qos: 0 as const, retain: false };

        expect(EVENT_KINDS.mqtt.address({ ...COMPOSED, publish }, 'Saludo')).toEqual({
            properties: undefined,
            qos: undefined,
            retain: undefined,
            topic: undefined,
        });
    });
});
