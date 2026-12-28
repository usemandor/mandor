import { SEND_LOG_BODY_MAX, type RequestSendLog } from '@mandor/ipc';
import { bodyTextOf, charsetOf, declaredTypeOf, type HttpResponse } from '@mandor/schema';
import type { SendEvent, SendObserver } from '@mandor/runner';

/** The first characters of a body, as the console is told them. */
function clipped(text: string): string {
    return text.length > SEND_LOG_BODY_MAX ? text.slice(0, SEND_LOG_BODY_MAX) : text;
}

/** The body that left, when it reads as text: a file or an image is no line of a console. */
function sentBodyOf({ bytes: body, headers }: NonNullable<SendEvent['sent']>): { body?: string } {
    // Of a streamed body the console is told what was typed, never its files.
    const bytes = body instanceof Uint8Array ? body : body?.outline;

    if (bytes === undefined || bytes.length === 0) {
        return {};
    }

    const charset = charsetOf(declaredTypeOf({ body: null, headers }));

    try {
        return { body: clipped(new TextDecoder(charset, { fatal: true }).decode(bytes)) };
    } catch {
        return {};
    }
}

/**
 * The body that came back, when it stayed in memory and reads as text; one written to disk stays
 * there. The window border redacts what it is told, so it is told the text a secret reads in.
 */
function answerBodyOf(response: HttpResponse): { body?: string } {
    const text = bodyTextOf(response);

    if (text === undefined || text === '') {
        return {};
    }

    return { body: clipped(text) };
}

function answerOf(response: HttpResponse): NonNullable<RequestSendLog['answer']> {
    const { status, statusText, headers, sizes, timings } = response;

    return {
        status,
        statusText,
        totalMs: timings.totalMs,
        bodyBytes: sizes.bodyBytes,
        headers,
        ...answerBodyOf(response),
    };
}

/** What the console of the window writes of a send: what left, and what came back or why not. */
export function sendLogOf(event: SendEvent): RequestSendLog {
    const { sent, outcome } = event;
    const log: RequestSendLog = { sendId: event.input.sendId };

    if (sent !== undefined) {
        log.sent = {
            method: sent.method,
            url: sent.url,
            headers: sent.headers,
            ...sentBodyOf(sent),
        };
    }

    if (!outcome.ok) {
        log.error = { code: outcome.error.code, message: outcome.error.message };
    }

    const response = outcome.ok ? outcome.value : outcome.response;

    if (response !== undefined) {
        log.answer = answerOf(response);
    }

    return log;
}

/**
 * The watcher of sends that first tells the window how each one ended, then hands it to the next.
 * Telling comes first and cannot fail the next one: the push is a message, the disk is not.
 */
export function tellingSendLog(
    tell: (log: RequestSendLog) => void,
    next: SendObserver,
): SendObserver {
    return async (event) => {
        tell(sendLogOf(event));
        await next(event);
    };
}
