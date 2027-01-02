import { fitsHeaderValue } from '../client/assert-sendable.js';

const RESUME_HEADER = 'Last-Event-ID';

/** What a request for an event stream says on its own; the person's headers win over it. */
const OWN_HEADERS = { Accept: 'text/event-stream', 'Cache-Control': 'no-cache' };

/**
 * What does not travel as written: the lines of the connection, which `undici` writes on its own
 * and refuses, and the length of a body a GET does not have. They come along when a request is
 * pasted from another tool, and Request leaves them out too.
 */
const LEFT_OUT = ['content-length', 'expect', 'keep-alive', 'transfer-encoding', 'upgrade'];

type Named = Map<string, [string, string]>;

function put(named: Named, headers: Record<string, string>): void {
    for (const [name, value] of Object.entries(headers)) {
        named.set(name.toLowerCase(), [name, value]);
    }
}

/**
 * An id travels as its UTF-8 bytes, which Node writes one per character. An empty one, or one
 * with a control no header can carry, is not sent.
 */
function resumeHeaderOf(lastEventId: string): Record<string, string> {
    const bytes = Buffer.from(lastEventId).toString('latin1');

    return lastEventId === '' || !fitsHeaderValue(bytes) ? {} : { [RESUME_HEADER]: bytes };
}

/** The id a request asks to go on from: none when it is not one a header can carry. */
export function resumedAfterOf(lastEventId: string | undefined): string | undefined {
    const asked = lastEventId !== undefined && RESUME_HEADER in resumeHeaderOf(lastEventId);

    return asked ? lastEventId : undefined;
}

/**
 * The headers of one request. Once the stream said an id, it takes the place of any the person
 * wrote: theirs was where to start, and asking for it again would repeat what already arrived.
 */
export function sseHeadersOf(
    headers: Record<string, string> | undefined,
    lastEventId: string | undefined,
): Record<string, string> {
    const named: Named = new Map();

    put(named, OWN_HEADERS);
    put(named, headers ?? {});

    for (const name of LEFT_OUT) {
        named.delete(name);
    }

    if (lastEventId !== undefined) {
        named.delete(RESUME_HEADER.toLowerCase());
        put(named, resumeHeaderOf(lastEventId));
    }

    return Object.fromEntries(named.values());
}
