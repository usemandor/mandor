import { mediaTypeOf, PLAIN_BODY_TYPES, type InteropResponseExample } from '@mandor/interop-core';
import type { ResponseCookie, ResponseHeader } from '@mandor/schema';

import type { PostmanResponse } from '../document/postman-collection-schema.js';
import { exampleRequestOf } from './example-request-of.js';

const PREVIEW_TYPES = new Map<string, string>(Object.entries(PLAIN_BODY_TYPES));

/**
 * The saved examples of a request, with the status and the content type they were saved with, what
 * else they answered, and the request that got that answer.
 */
export function responsesOf(
    responses: readonly PostmanResponse[] | null | undefined,
): InteropResponseExample[] {
    return (responses ?? []).map((response) => {
        const status =
            response.code === undefined || response.code === null ? '' : String(response.code);

        return {
            name: nameOf(response.name, status),
            status,
            contentType: contentTypeOf(response),
            body: response.body ?? '',
            ...detailsOf(response),
        };
    });
}

type ExampleDetails = Pick<InteropResponseExample, 'headers' | 'cookies' | 'sentWith'>;

function detailsOf(response: PostmanResponse): ExampleDetails {
    const headers = headersOf(response);
    const cookies = cookiesOf(response);
    const original = response.originalRequest;

    return {
        ...(headers.length === 0 ? {} : { headers }),
        ...(cookies.length === 0 ? {} : { cookies }),
        ...(original === undefined || original === null
            ? {}
            : { sentWith: exampleRequestOf(original) }),
    };
}

/** The headers it answered with, as they came: the type is read of them, not taken out. */
function headersOf(response: PostmanResponse): ResponseHeader[] {
    return (response.header ?? []).flatMap((row) => {
        const key = row.key ?? '';

        return key.trim() === '' ? [] : [{ name: key, value: row.value ?? '' }];
    });
}

function cookiesOf(response: PostmanResponse): ResponseCookie[] {
    return (response.cookie ?? []).flatMap((cookie) => {
        const name = cookie.name ?? '';

        return name === ''
            ? []
            : [
                  {
                      name,
                      value: cookie.value ?? '',
                      domain: filled(cookie.domain),
                      path: filled(cookie.path),
                      expires: filled(cookie.expires),
                      httpOnly: cookie.httpOnly === true,
                      secure: cookie.secure === true,
                  },
              ];
    });
}

/** A text the file leaves blank says nothing: Postman asks for a domain and a path in any case. */
function filled(text: string | null | undefined): string | undefined {
    return text === null || text === '' ? undefined : text;
}

function nameOf(name: string | null | undefined, status: string): string {
    if (name !== undefined && name !== null && name.trim() !== '') {
        return name;
    }

    return status === '' ? 'response' : status;
}

/** The media type the headers say, or the one the preview says when they say none. */
function contentTypeOf(response: PostmanResponse): string {
    const header = response.header?.find((row) => row.key?.toLowerCase() === 'content-type');
    const said = mediaTypeOf(header?.value ?? '');

    return said === '' ? (PREVIEW_TYPES.get(response._postman_previewlanguage ?? '') ?? '') : said;
}
