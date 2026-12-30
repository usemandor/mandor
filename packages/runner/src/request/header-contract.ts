import {
    arrivedType,
    type HttpResponse,
    isTransportHeader,
    type RequestExample,
    typeAsked,
} from '@mandor/schema';

import { answerRedactor } from '../secret/redact-message.js';
import type { ContractDifference } from './contract-differences.js';

/** How the content type of an answer with a body breaks what its example declares. */
export function typeDifference(
    example: RequestExample,
    response: HttpResponse,
): ContractDifference | undefined {
    const asked = typeAsked(example);
    const got = arrivedType(response);

    if (asked === undefined || got === undefined || asked.admits(got)) {
        return undefined;
    }

    const shown = got === '' ? 'none' : answerRedactor()(got);

    return { field: 'Content-Type', expected: asked.expected, got: shown };
}

/**
 * The headers the example documents that did not come; their values are not compared. The content
 * type is not among them: it is compared apart.
 */
export function missingHeaders(example: RequestExample, response: HttpResponse): string[] {
    const came = new Set(response.headers.map(([name]) => name.toLowerCase()));

    return (example.headers ?? [])
        .map(({ name }) => name)
        .filter((name) => {
            const key = name.trim().toLowerCase();

            const asked = key !== '' && key !== 'content-type' && !isTransportHeader(key);

            return asked && !came.has(key);
        });
}
