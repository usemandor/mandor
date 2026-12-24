import type { MessageKind } from '../../../../../src/renderer/composer/composed-kind.js';
import { EVENT_KINDS } from '../../../../../src/renderer/events/event-kinds.js';

/**
 * Puts an event in front of a connection, which is what the panel needs before it draws the
 * composer at all: a connection holding none answers with the way back to the collection.
 */
export function openComposerEvent(connectionId: string, kind: MessageKind = 'message'): void {
    EVENT_KINDS[kind].store.getState().select(connectionId, {
        event: '',
        eventName: 'Saludo',
        eventResource: 'mandor://demo/payments/item/message/saludo',
        payload: '',
        payloadType: 'json',
        schema: '',
        expectAck: { enabled: false, timeoutMs: 10_000 },
    });
}
