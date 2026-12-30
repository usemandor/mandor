import { describe, expect, it, vi } from 'vitest';

import { connectionActions } from '../../../../../src/renderer/features/connections/lib/connection-actions.js';
import { openSocket } from '../../../../../src/renderer/features/connections/lib/open-socket.js';
import { reconnectConnection } from '../../../../../src/renderer/features/connections/lib/reconnect-connection.js';
import { sendComposerMessage } from '../../../../../src/renderer/features/connections/lib/send-composer-message.js';
import { requestConnectionToggle } from '../../../../../src/renderer/features/connections/lib/toggle-connection.js';

vi.mock('../../../../../src/renderer/features/connections/lib/send-composer-message.js', () => ({
    sendComposerMessage: vi.fn(),
}));
vi.mock('../../../../../src/renderer/features/connections/lib/open-socket.js', () => ({
    openSocket: vi.fn(() => Promise.resolve(true)),
}));
vi.mock('../../../../../src/renderer/features/connections/lib/reconnect-connection.js', () => ({
    reconnectConnection: vi.fn(() => Promise.resolve()),
}));
vi.mock('../../../../../src/renderer/features/connections/lib/toggle-connection.js', () => ({
    requestConnectionToggle: vi.fn(),
}));

const COMPOSER_EVENT = {
    dirty: false,
    event: '',
    eventName: 'Saludo',
    eventResource: 'mandor://demo/events/item/message/saludo',
    expectAck: { enabled: true, timeoutMs: 500 },
    payload: '',
    payloadType: 'json',
    schema: '',
} as const;

function actionsOf(changes: Record<string, unknown> = {}) {
    const input = {
        composerEvent: undefined,
        connection: { id: 'alpha' } as never,
        connectionId: 'alpha',
        eventName: 'Saludo',
        live: false,
        notify: vi.fn(),
        payloadType: 'json' as const,
        scope: { workspaceId: 'events' },
        translate: vi.fn(),
        ...changes,
    };

    return connectionActions(input as never);
}

describe('the actions of one connection', () => {
    it('opens the socket past its scripts, in the workspace it is in', () => {
        actionsOf().faultActions.connectWithoutScripts();

        expect(openSocket).toHaveBeenCalledWith(
            { id: 'alpha' },
            { workspaceId: 'events' },
            { skipScripts: true },
        );
    });

    it('takes the connection to the address written now, in the workspace it is in', () => {
        actionsOf().onReconnect();

        expect(reconnectConnection).toHaveBeenCalledWith(
            { id: 'alpha' },
            { workspaceId: 'events' },
        );
    });

    it('reconnects nothing while no workspace is open', () => {
        vi.mocked(reconnectConnection).mockClear();
        actionsOf({ scope: null }).onReconnect();

        expect(reconnectConnection).not.toHaveBeenCalled();
    });

    it('opens nothing past the scripts while no workspace is open', () => {
        vi.mocked(openSocket).mockClear();
        actionsOf({ scope: null }).faultActions.connectWithoutScripts();

        expect(openSocket).not.toHaveBeenCalled();
    });

    it.each([
        ['its name when it has no event of its own', '', 'Saludo'],
        ['its own event over its name', 'chat:message', 'chat:message'],
        ['its name when the field was left blank', '  ', 'Saludo'],
    ])('sends as %s, with the ack the composer waits for', (_case, event, emitted) => {
        const { onSend } = actionsOf({ composerEvent: { ...COMPOSER_EVENT, event } });

        onSend('hola');

        expect(sendComposerMessage).toHaveBeenLastCalledWith(
            expect.objectContaining({
                event: emitted,
                expectAck: { enabled: true, timeoutMs: 500 },
            }),
        );
    });

    it('sends a binary draft in the encoding the composer holds', () => {
        const { onSend } = actionsOf({
            composerEvent: { ...COMPOSER_EVENT, binaryEncoding: 'hex', payloadType: 'binary' },
            payloadType: 'binary',
        });

        onSend('68 69');

        expect(sendComposerMessage).toHaveBeenLastCalledWith(
            expect.objectContaining({ binaryEncoding: 'hex', payloadType: 'binary' }),
        );
    });

    it('sends fire and forget when the composer holds free text', () => {
        const { onSend } = actionsOf();

        onSend('hola');

        expect(sendComposerMessage).toHaveBeenCalledWith(
            expect.objectContaining({ expectAck: undefined, eventName: '' }),
        );
    });

    it('toggles with the connection and the live state', () => {
        const notify = vi.fn();
        const translate = vi.fn();
        const { onToggle } = actionsOf({ live: true, notify, translate });

        onToggle();

        expect(requestConnectionToggle).toHaveBeenCalledWith(
            expect.objectContaining({ live: true, notify, translate }),
        );
    });
});
