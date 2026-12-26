import { createSocketIoMessageItem } from '@mandor/schema';
import { describe, expect, it } from 'vitest';

import type { HeldMessage } from '../../../../../src/renderer/features/messages/lib/held-message.js';
import { retypedMessage } from '../../../../../src/renderer/features/messages/lib/retyped-message.js';

const SOCKETIO: HeldMessage = {
    ...createSocketIoMessageItem({ name: 'order:update' }),
    expectAck: { enabled: true, timeoutMs: 3000 },
    kind: 'socketio',
};

describe('a message of another type', () => {
    it('takes its event to the channel', () => {
        const next = retypedMessage({ ...SOCKETIO, event: 'order:created' }, 'message');

        expect(next).toMatchObject({ channel: 'order:created', kind: 'message' });
        expect(next.event).toBeUndefined();
    });

    it('takes no channel out of an event that only says the name', () => {
        const next = retypedMessage({ ...SOCKETIO, event: 'order:update' }, 'message');

        expect(next.channel).toBeUndefined();
    });

    it('takes its channel to the event', () => {
        const next = retypedMessage(
            { ...SOCKETIO, channel: 'prices', event: undefined, kind: 'message' },
            'socketio',
        );

        expect(next).toMatchObject({ event: 'prices', kind: 'socketio' });
        expect(next.channel).toBeUndefined();
    });

    it('keeps holding the wait for a reply, for the way back', () => {
        const next = retypedMessage(SOCKETIO, 'message');

        expect(next.expectAck).toEqual({ enabled: true, timeoutMs: 3000 });
    });
});
