import { z } from 'zod';

import type { EventSource } from './event-source.js';
import type { HeardEvent } from './heard-events.js';

/** The name the answer of a call gives its last part when the server refused the call. */
const STATUS_EVENT = 'status';

const callEndingSchema = z.object({
    code: z.number(),
    details: z.array(z.unknown()).catch([]),
    message: z.string().catch(''),
    status: z.string(),
});

/** How a call ended, as its answer writes it after the messages. */
export type CallEnding = z.infer<typeof callEndingSchema>;

function parsed(text: string): unknown {
    try {
        return JSON.parse(text);
    } catch {
        return undefined;
    }
}

/**
 * The end of a call, when that is what an event is. A message of a call has no name, so the one
 * called `status` is the status the server ended it with and nothing it sent; a server of events
 * may name its own that way, and there it is an event like any other.
 */
export function callEndingOf(event: HeardEvent, source: EventSource): CallEnding | undefined {
    if (source !== 'call' || event.event !== STATUS_EVENT) {
        return undefined;
    }

    return callEndingSchema.safeParse(parsed(event.data)).data;
}

/** How many of a list the server sent: the end of a call is a line of it, and no message. */
export function messagesIn(events: readonly HeardEvent[], source: EventSource): number {
    const last = events.at(-1);
    const ended = last !== undefined && callEndingOf(last, source) !== undefined;

    return events.length - Number(ended);
}

/** The status as it is said everywhere a call is: its name and then its number. */
export function statusNameOf({ code, status }: CallEnding): string {
    return `${status} (${String(code)})`;
}
