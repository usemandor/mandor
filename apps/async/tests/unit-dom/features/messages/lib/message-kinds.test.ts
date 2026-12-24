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
});
