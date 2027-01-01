import type { HttpResponse } from './http-response.js';

/** The charset a `content-type` declares, quoted or not, whatever its case. */
const DECLARED_CHARSET = /;\s*charset\s*=\s*"?([^";\s]+)/iu;

/**
 * The type of a response as given, parameters included: the one of a body the app wrote, else the
 * one kept with a body written to disk, else read off the headers; empty when it names none.
 */
export function declaredTypeOf(
    response: Pick<HttpResponse, 'body' | 'headers' | 'bodyType'>,
): string {
    if (response.bodyType !== undefined) {
        return response.bodyType;
    }

    if (response.body?.kind === 'stored') {
        return response.body.contentType;
    }

    return response.headers.find(([name]) => name.toLowerCase() === 'content-type')?.[1] ?? '';
}

/**
 * The decoder for the charset a `content-type` declares, by the name the platform gives it:
 * `iso-8859-1` reads as `windows-1252`, as a browser reads it. A type that declares none, or one
 * nobody knows, reads as UTF-8. The screen and the scripts read a body by this one rule.
 */
export function charsetOf(declaredType: string): string {
    const label = DECLARED_CHARSET.exec(declaredType)?.[1];

    if (label === undefined) {
        return 'utf-8';
    }

    try {
        return new TextDecoder(label).encoding;
    } catch {
        return 'utf-8';
    }
}

/** The whole parameter, its closing quote included. */
const CHARSET_PARAMETER = /;\s*charset\s*=\s*(?:"[^"]*"|[^;\s]*)/iu;

/** The headers of a body kept as text: the charset its type named is no longer the one it is in. */
export function declaredAsUtf8(headers: HttpResponse['headers']): HttpResponse['headers'] {
    return headers.map(([name, value]) => {
        if (name.toLowerCase() !== 'content-type') {
            return [name, value];
        }

        return [name, value.replace(CHARSET_PARAMETER, '; charset=utf-8')];
    });
}
