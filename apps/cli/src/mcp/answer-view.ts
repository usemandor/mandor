import type { HttpResponse } from '@mandor/schema';

/**
 * How much of a body an agent is handed, in bytes of UTF-8: enough to judge an answer by, while a
 * page of HTML or a dump of records would cost it more than it tells.
 */
export const SHOWN_BYTES = 32 * 1024;

/** A body as the agent reads it: its text, cut, or why it has none and how big it was. */
type BodyView =
    | { text: string; bytes: number; truncated: boolean }
    | { omitted: 'binary' | 'large'; bytes: number; contentType: string | null };

/** What an agent reads of an answer: status, headers and body. */
export type AnswerView = {
    status: number;
    statusText: string;
    headers: [string, string][];
    body: BodyView | null;
};

/** The start of a text that fits in `SHOWN_BYTES`: whole characters only, never half of one. */
export function shownText(text: string): { text: string; truncated: boolean } {
    const { read } = new TextEncoder().encodeInto(text, new Uint8Array(SHOWN_BYTES));

    return { text: text.slice(0, read), truncated: read < text.length };
}

function contentTypeOf(headers: readonly [string, string][]): string | null {
    return headers.find(([name]) => name.toLowerCase() === 'content-type')?.[1] ?? null;
}

function bodyView({ body, headers, sizes }: HttpResponse): BodyView | null {
    const bytes = sizes.bodyBytes;

    if (body === null) {
        return null;
    }

    if (body.kind === 'stored') {
        return { omitted: 'large', bytes, contentType: body.contentType };
    }

    if (body.encoding === 'base64') {
        return { omitted: 'binary', bytes, contentType: contentTypeOf(headers) };
    }

    // The byte order mark is bytes of the body, not text of it: an agent parses what it reads.
    const shown = shownText(body.text.replace(/^\uFEFF/u, ''));

    return { text: shown.text, bytes, truncated: shown.truncated };
}

/**
 * An answer as the agent reads it. The run hid every secret in it before handing it here, so
 * the cut never leaves the first characters of one behind.
 */
export function answerView(response: HttpResponse): AnswerView {
    return {
        status: response.status,
        statusText: response.statusText,
        headers: response.headers,
        body: bodyView(response),
    };
}
