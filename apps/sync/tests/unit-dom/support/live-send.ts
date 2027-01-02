import { liveStore } from '../../../src/renderer/features/requests/lib/live-store.js';
import { httpResponseWith, textBody } from './http-response.js';

export const SEND_ID = '6f0c2f8e-7a3b-4c52-9a38-0d3f8b8c3e11';

/** The head main sends of an answer of events, with nothing of its body yet. */
export const EVENTS_HEAD = httpResponseWith({
    body: textBody(''),
    headers: [['content-type', 'text/event-stream']],
});

/** The window hears the head of a send, as `onLive` would tell it. */
export function hearHead(sendId = SEND_ID): void {
    liveStore.getState().receive({ kind: 'head', sendId, response: EVENTS_HEAD });
}

/** The window hears one batch of events of a send. */
export function hearEvents(data: readonly string[], transferredBytes = 2048): void {
    liveStore.getState().receive({
        kind: 'events',
        sendId: SEND_ID,
        events: data.map((one) => ({ at: 0, data: one })),
        transferredBytes,
        dropped: 0,
        oversized: 0,
    });
}
