import { describe, expect, it } from 'vitest';

import type { HeldMessage } from '../../../../../src/renderer/features/messages/lib/held-message.js';
import { MESSAGE_KINDS } from '../../../../../src/renderer/features/messages/lib/message-kinds.js';

const MESSAGE: HeldMessage = {
    channel: 'pedidos',
    kind: 'message',
    name: 'Saludo',
    payload: '',
    payloadType: 'json',
};

describe('what each kind of message does its own way', () => {
    it('knows a WebSocket message by its channel', () => {
        const { address, changed, written } = MESSAGE_KINDS.message;

        expect(address(MESSAGE)).toBe('pedidos');
        expect(written(MESSAGE)).toBe('pedidos');
        expect(changed('pagos')).toEqual({ channel: 'pagos' });
        expect(changed('  ')).toEqual({ channel: undefined });
    });

    it('knows a Socket.IO message by its event, or else by its name', () => {
        const { address, changed, written } = MESSAGE_KINDS.socketio;
        const message: HeldMessage = { ...MESSAGE, kind: 'socketio' };

        expect(address(message)).toBe('Saludo');
        expect(written(message)).toBe('');
        expect(address({ ...message, event: 'chat:hello' })).toBe('chat:hello');
        expect(changed('chat:hello')).toEqual({ event: 'chat:hello' });
        expect(changed('')).toEqual({ event: undefined });
    });

    it('says in the line under the name only an address of its own', () => {
        const socketio: HeldMessage = { ...MESSAGE, channel: undefined, kind: 'socketio' };

        expect(MESSAGE_KINDS.message.said(MESSAGE)).toBe('pedidos');
        expect(MESSAGE_KINDS.socketio.said({ ...socketio, event: 'Saludo' })).toBe('');
        expect(MESSAGE_KINDS.socketio.said({ ...socketio, event: 'chat:hello' })).toBe(
            'chat:hello',
        );
    });

    it('waits for an answer only where the transport names its events', () => {
        const message: HeldMessage = { ...MESSAGE, expectAck: { enabled: true, timeoutMs: 1000 } };

        expect(MESSAGE_KINDS.message.awaits(message)).toBe(false);
        expect(MESSAGE_KINDS.socketio.awaits(message)).toBe(true);
        expect(MESSAGE_KINDS.socketio.awaits(MESSAGE)).toBe(false);
    });
});
