import type { Degradation, InteropResponseExample } from '@mandor/interop-core';
import {
    exampleOverrides,
    type HttpSend,
    type RequestExample,
    type SendableBody,
} from '@mandor/schema';

import { requestBodyOf } from './request-body-of.js';
import { requestLinesOf, withRawType } from './request-lines-of.js';

type ExampleMapping = { example: RequestExample<SendableBody>; degradations: Degradation[] };

function exampleOf(
    { sentWith, ...example }: InteropResponseExample,
    parent: HttpSend,
): ExampleMapping {
    if (sentWith === undefined) {
        return { example, degradations: [] };
    }

    const body = requestBodyOf(sentWith.requestBody);
    const lines = requestLinesOf(sentWith.parameters);
    const request = exampleOverrides(parent, {
        ...parent,
        ...lines,
        headers: withRawType(lines.headers, sentWith.requestBody),
        body: body.body,
        auth: sentWith.auth ?? parent.auth,
        description: sentWith.description ?? parent.description,
    });

    return {
        example: request === undefined ? example : { ...example, request },
        degradations: body.degradations,
    };
}

/**
 * The examples of a request. Of the request each was saved with, Mandor keeps what it changes of
 * `parent`: the rest is the parent's, so an example saved with the same request keeps nothing.
 */
export function examplesOf(
    responses: readonly InteropResponseExample[],
    parent: HttpSend,
): { examples: RequestExample<SendableBody>[]; degradations: Degradation[] } {
    const mapped = responses.map((response) => exampleOf(response, parent));

    return {
        examples: mapped.map(({ example }) => example),
        degradations: mapped.flatMap(({ degradations }) => degradations),
    };
}
