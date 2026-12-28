import { type HttpResponse, type RequestExample, withHeaderDetails } from '@mandor/schema';

import { bodyUnread, exampleOf } from '../example-of.js';

/**
 * The example with what came taken as what it expects: the status, the type, the body, and the
 * headers and cookies when there were any; what was said of a header stays. What names it, what its request changes and what it
 * leaves out of a comparison are the person's, and stay; so does the expected body when the one
 * that came was not read.
 */
export function acceptedExample(example: RequestExample, response: HttpResponse): RequestExample {
    const { body, contentType, cookies, headers, status } = exampleOf(response);
    const kept = Object.fromEntries(
        Object.entries(example).filter(([key]) => key !== 'cookies' && key !== 'headers'),
    ) as RequestExample;

    return {
        ...kept,
        body: bodyUnread(response) ? example.body : body,
        ...(cookies !== undefined && { cookies }),
        contentType,
        ...(headers !== undefined && { headers: withHeaderDetails(headers, example.headers) }),
        status,
    };
}
