import type { Empty, Result, WsOpenRequest } from '@mandor/ipc';

/** What only SockJS answers: its welcome, and Spring's words to what it takes for no upgrade. */
const OF_SOCKJS = ['Welcome to SockJS!', 'Can "Upgrade" only to "WebSocket"'];

/** The address of the plain WebSocket a SockJS endpoint offers ends this way. */
const DIRECT = /\/websocket\/?(?:\?|$)/u;

/** Whether the refusal reads as a SockJS endpoint dialled as if it were a WebSocket. */
function isSockJs(request: WsOpenRequest, answer: string): boolean {
    if (DIRECT.test(request.template.url)) {
        return false;
    }

    return OF_SOCKJS.some((said) => answer.includes(said));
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
