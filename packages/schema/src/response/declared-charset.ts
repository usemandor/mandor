import type { HttpResponse } from './http-response.js';

/** The charset a `content-type` declares, quoted or not, whatever its case. */
const DECLARED_CHARSET = /;\s*charset\s*=\s*"?([^";\s]+)/iu;

/**
 * The type of a response as given, parameters included: kept with a body written to disk, read off
 * the headers otherwise, and empty when it names none.
 */
export function declaredTypeOf(response: Pick<HttpResponse, 'body' | 'headers'>): string {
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
