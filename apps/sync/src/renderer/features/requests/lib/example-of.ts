import { bodyTextOf, type HttpResponse, type RequestExample } from '@mandor/schema';

import { contentTypeOf } from '../../../response/lib/body-views.js';

/** The body of a response as text, or nothing when it reads as none or went to disk. */
export function textOfResponse(response: HttpResponse): string {
    return bodyTextOf(response) ?? '';
}

/**
 * Whether the response came with a body that is not read as text: bytes that are none in its
 * charset, or so big it went to disk. Nothing is known of what it says, so it is neither the same
 * as another nor different.
 */
export function bodyUnread(response: HttpResponse): boolean {
    return response.body !== null && bodyTextOf(response) === undefined;
}

/**
 * A response kept as an example of the request: named by its status, with its type and the body
 * as text. A body that came as bytes, or so big it went to disk, is not text an example can
 * hold, and the example keeps the status and the type without it.
 */
export function exampleOf(response: HttpResponse): RequestExample {
    const status = String(response.status);

    return {
        body: textOfResponse(response),
        ...(response.cookies.length > 0 && { cookies: response.cookies }),
        contentType: contentTypeOf(response),
        ...(response.headers.length > 0 && {
            headers: response.headers.map(([name, value]) => ({ name, value })),
        }),
        name: [status, response.statusText].filter((part) => part !== '').join(' '),
        status,
    };
}
