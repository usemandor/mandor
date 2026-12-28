import { charsetOf, declaredTypeOf } from './declared-charset.js';
import type { HttpResponse } from './http-response.js';

type InlineBody = Extract<NonNullable<HttpResponse['body']>, { kind: 'inline' }>;

/** The bytes of a body that stayed in memory, as they came. */
function bytesOf(body: InlineBody): Uint8Array {
    if (body.encoding === 'utf8') {
        return new TextEncoder().encode(body.text);
    }

    return Uint8Array.from(atob(body.data), (char) => char.charCodeAt(0));
}

/** What crossed as UTF-8, without its byte order mark; bytes that are not have no text in it. */
function utf8TextOf(body: InlineBody): string | undefined {
    if (body.encoding !== 'utf8') {
        return undefined;
    }

    return body.text.replace(/^\u{FEFF}/u, '');
}

/**
 * The text of a body that stayed in memory, read in the charset its type declares —UTF-8 when it
 * declares none— and without its byte order mark: the one rule the screen, the scripts, the
 * contract and whoever keeps the body go by. Nothing when there is no text to read: no body, one
 * written to disk, or bytes that are not valid in that charset.
 */
export function bodyTextOf(response: Pick<HttpResponse, 'body' | 'headers'>): string | undefined {
    const { body } = response;

    if (body?.kind !== 'inline') {
        return undefined;
    }

    const charset = charsetOf(declaredTypeOf(response));

    // In UTF-8 the transport already said which it is: text, or bytes that are none.
    if (charset === 'utf-8') {
        return utf8TextOf(body);
    }

    try {
        return new TextDecoder(charset, { fatal: true }).decode(bytesOf(body));
    } catch {
        return undefined;
    }
}
