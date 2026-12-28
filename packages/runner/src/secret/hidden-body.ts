import { bodyTextOf, declaredAsUtf8, type HttpResponse } from '@mandor/schema';

type Told = Pick<HttpResponse, 'body' | 'headers'>;

/**
 * The body of an answer with its secrets hidden, searched in the text it reads as: in UTF-16 or
 * Latin-1 its bytes spell them in a way no search of what crossed finds. One that holds none
 * comes back with the bytes that came; one that did is kept as that text, and says it is UTF-8.
 * What reads as no text is left as it is.
 */
export function hiddenBody({ body, headers }: Told, hide: (text: string) => string): Told {
    const text = bodyTextOf({ body, headers });
    const hidden = text === undefined ? undefined : hide(text);

    if (hidden === undefined || hidden === text) {
        return { body, headers };
    }

    return {
        body: { kind: 'inline', encoding: 'utf8', text: hidden },
        headers: declaredAsUtf8(headers),
    };
}
