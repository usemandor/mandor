import type { Empty, Result, WsOpenRequest } from '@mandor/ipc';

/** The status a STOMP endpoint behind SockJS may refuse an upgrade with. */
const BAD_REQUEST = /^HTTP 400\b/u;

/** The address of the plain WebSocket a SockJS endpoint offers ends this way. */
const DIRECT = /\/websocket\/?(?:\?|$)/u;

/** Whether the refusal reads as a SockJS endpoint dialled as if it were a WebSocket. */
function isSockJs(request: WsOpenRequest, answer: string): boolean {
    if (DIRECT.test(request.template.url)) {
        return false;
    }

    // Spring welcomes an upgrade asked of the base of a SockJS endpoint.
    return (
        answer.includes('Welcome to SockJS!') ||
        (request.transport === 'stomp' && BAD_REQUEST.test(answer))
    );
}

/**
 * The refusal of an open, naming the address to use when what answered was SockJS. The address
 * is the person's: it is said, never changed.
 */
export function sockJsRefusal(request: WsOpenRequest, result: Result<Empty>): Result<Empty> {
    if (result.ok || result.error.code !== 'ws-open-rejected') {
        return result;
    }

    if (!isSockJs(request, result.error.answer ?? '')) {
        return result;
    }

    return { ok: false, error: { ...result.error, code: 'ws-open-sockjs' } };
}
