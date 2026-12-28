import { Cookie } from 'tough-cookie';

/** Marks a cookie of the jar whose bytes are not UTF-8: it goes back one byte a character. */
const LATIN1 = 'mandor-latin1';

const UTF8 = new TextDecoder('utf-8', { fatal: true });

/** What no header may carry: a send with one dies before it leaves. */
// eslint-disable-next-line no-control-regex -- they are what is looked for.
const UNSENDABLE = /[\x00-\x08\x0a-\x1f\x7f]/;

/** What a header one character a byte says in UTF-8, or nothing when its bytes are not that. */
function asUtf8(wire: string): string | undefined {
    try {
        return UTF8.decode(Buffer.from(wire, 'latin1'));
    } catch {
        return undefined;
    }
}

/** A `Cookie` header as it goes on the wire, read back as the text a person wrote. */
export function cookieText(header: string): string {
    return header
        .split('; ')
        .map((pair) => asUtf8(pair) ?? pair)
        .join('; ');
}

/**
 * A `Set-Cookie` line, one character a byte, as the cookie the jar keeps: readable, its value
 * read as UTF-8 or, failing that, as Latin-1, which is marked so it can be written back.
 */
export function cookieOfLine(line: string): Cookie | undefined {
    const text = asUtf8(line);
    const cookie = Cookie.parse(text ?? line);

    if (cookie !== undefined && text === undefined) {
        cookie.extensions = [...(cookie.extensions ?? []), LATIN1];
    }

    return cookie;
}

/** `name=value` with the bytes the server gave, one character each: what the wire is written in. */
export function cookieBytes(cookie: Cookie): string {
    const text = cookie.cookieString();

    return cookie.extensions?.includes(LATIN1) === true
        ? text
        : Buffer.from(text, 'utf8').toString('latin1');
}

/** Whether a header may carry these bytes. */
export function isSendable(bytes: string): boolean {
    return !UNSENDABLE.test(bytes);
}
