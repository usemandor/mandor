import type { AckDue } from '../client/message-delivery.js';
import type { WsMessage } from '../client/ws-message.js';
import { headerOf, type StompFrame } from './stomp-frame.js';
import { utf8Of } from './utf8-text.js';

const OWN_ID = /^\d+$/u;

function bodyOf(bytes: Uint8Array) {
    const text = utf8Of(bytes);

    if (text === undefined) {
        return { kind: 'binary', data: bytes } as const;
    }

    return { kind: 'text', data: text } as const;
}

/** What this client knows of a MESSAGE beyond its frame. */
type Known = { ackDue?: AckDue | undefined; subscribedTo?: string | undefined };

/** A MESSAGE as the timeline takes it: text only when its bytes are UTF-8. */
export function messageOf(frame: StompFrame, { ackDue, subscribedTo }: Known = {}): WsMessage {
    const redelivered = headerOf(frame, 'redelivered');
    const contentType = headerOf(frame, 'content-type');
    const subscription = headerOf(frame, 'subscription') ?? '';
    const id = headerOf(frame, 'message-id');

    return {
        ...bodyOf(frame.body),
        event: headerOf(frame, 'destination'),
        ...(id === undefined ? {} : { eventId: id }),
        ...(redelivered === undefined ? {} : { dup: redelivered === 'true' }),
        ...(ackDue === undefined ? {} : { ackDue }),
        ...(subscribedTo === undefined ? {} : { subscribedTo }),
        properties: {
            userProperties: frame.headers,
            ...(contentType === undefined ? {} : { contentType }),
            ...(OWN_ID.test(subscription) ? { subscriptionIds: [Number(subscription)] } : {}),
        },
    };
}
