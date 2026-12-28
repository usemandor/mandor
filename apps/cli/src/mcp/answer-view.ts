import { bodyTextOf, type HttpResponse } from '@mandor/schema';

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
    /** The send failed once the head had arrived: the body is only what came of it. */
    incomplete?: true;
};

/** The start of a text that fits in `SHOWN_BYTES`: whole characters only, never half of one. */
export function shownText(text: string): { text: string; truncated: boolean } {
    const { read } = new TextEncoder().encodeInto(text, new Uint8Array(SHOWN_BYTES));

    return { text: text.slice(0, read), truncated: read < text.length };
}

function contentTypeOf(headers: readonly [string, string][]): string | null {
    return headers.find(([name]) => name.toLowerCase() === 'content-type')?.[1] ?? null;
}

function bodyView(response: HttpResponse): BodyView | null {
    const { body, headers, sizes } = response;
    const bytes = sizes.bodyBytes;

    if (body === null) {
        return null;
    }

    if (body.kind === 'stored') {
        return { omitted: 'large', bytes, contentType: body.contentType };
    }

    const text = bodyTextOf(response);

    if (text === undefined) {
        return { omitted: 'binary', bytes, contentType: contentTypeOf(headers) };
    }

    const shown = shownText(text);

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
        ...(response.incomplete ? { incomplete: true } : {}),
    };
}

/**
 * What the agent reads of an answer: the answer itself, the errors of GraphQL it carried inside a
 * 200 when it carried any, and whether it was too large to be read for them, so a pass nobody
 * checked does not hide what it says, nor that nobody looked.
 */
export function answered(response: HttpResponse | null) {
    if (response === null) {
        return { response: null };
    }

    const { graphqlErrors, graphqlUninspected } = response;

    return {
        response: answerView(response),
        ...(graphqlErrors === undefined ? {} : { graphqlErrors }),
        ...(graphqlUninspected === undefined ? {} : { graphqlUninspected }),
    };
}
