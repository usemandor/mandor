import { z } from 'zod';

import type { ConnectionTransport } from './connection-transport.js';

// The scheme check lives in a pattern, not in z.url(), so the published JSON Schema carries it
// too. A url may carry `{{var}}` templates: what they resolve to is judged once, at dial time,
// so a url that carries one is held to the scheme alone and the pair is checked with it. A url
// that opens with a template takes its scheme from the environment, as `{{protocol}}://…` or
// `{{base_url}}/socket` do: nothing about it can be judged before the dial, which checks the
// scheme it resolved to. A url may also be empty: a connection is born with nothing in its
// address bar, and the dial is what refuses a url that says nowhere, never the file that keeps it.
const SCHEME = /^$|^\{\{[^{}]*\}\}|^wss?:\/\/|^https?:\/\/|^mqtts?:\/\/|^stomps?:\/\//;
const HAS_TEMPLATE = /\{\{[^{}]*\}\}/;
const SCHEME_FROM_VARIABLE = /^\{\{[^{}]*\}\}/;

/** What the contract says of a url whose scheme is fine and which still does not read as a url. */
export const URL_UNREADABLE = 'not an address that reads as a URL';

/**
 * A url with no scheme it takes is told by its scheme alone: whether it also reads is a question
 * for once it has one, and saying both would tell the person to fix how it is written first.
 */
function reads(value: string): boolean {
    return value === '' || !SCHEME.test(value) || HAS_TEMPLATE.test(value) || URL.canParse(value);
}

export const connectionUrlSchema = z
    .string()
    .regex(SCHEME)
    .refine(reads, { error: URL_UNREADABLE });

const SCHEMES: Record<ConnectionTransport, RegExp> = {
    graphql: /^wss?:\/\//,
    mqtt: /^(?:mqtts?|wss?):\/\//,
    socketio: /^https?:\/\//,
    sse: /^https?:\/\//,
    stomp: /^(?:stomps?|wss?):\/\//,
    websocket: /^wss?:\/\//,
};

/**
 * Whether the url speaks the scheme the transport dials. One whose scheme a variable carries
 * speaks whatever the variable resolves to, and the dial holds that against the transport.
 */
export function urlMatchesTransport(transport: ConnectionTransport, url: string): boolean {
    return SCHEME_FROM_VARIABLE.test(url) || SCHEMES[transport].test(url);
}
