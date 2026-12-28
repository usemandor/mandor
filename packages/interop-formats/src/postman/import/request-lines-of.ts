import type { InteropParameter, InteropRequestBody } from '@mandor/interop-core';
import type { RequestItem, RequestLine } from '@mandor/schema';

function linesAt(
    parameters: readonly InteropParameter[],
    place: 'query' | 'header' | 'path',
): RequestLine[] {
    return parameters
        .filter((parameter) => parameter.in === place)
        .map((parameter) => ({
            key: parameter.name,
            value: parameter.value,
            enabled: parameter.enabled ?? parameter.required,
            ...(parameter.bare === true ? { bare: true } : {}),
            ...(parameter.description === undefined ? {} : { description: parameter.description }),
        }));
}

/** The raw types no body type of Mandor says, which Postman writes on the request by itself. */
const UNSAID_TYPES = new Set(['text/html', 'application/javascript']);

/** The headers with the content type Postman would send for the body, when they write none. */
export function withRawType(
    headers: RequestLine[],
    body: InteropRequestBody | undefined,
): RequestLine[] {
    const type = body?.contentType ?? '';
    const written = headers.some(
        ({ key, enabled }) => enabled && key.toLowerCase() === 'content-type',
    );

    return written || !UNSAID_TYPES.has(type)
        ? headers
        : [...headers, { key: 'Content-Type', value: type, enabled: true }];
}

/** The parameters of an operation in the three tables of a request. */
export function requestLinesOf(
    parameters: readonly InteropParameter[],
): Pick<RequestItem, 'query' | 'headers' | 'pathParams'> {
    return {
        query: linesAt(parameters, 'query'),
        headers: linesAt(parameters, 'header'),
        pathParams: linesAt(parameters, 'path'),
    };
}
