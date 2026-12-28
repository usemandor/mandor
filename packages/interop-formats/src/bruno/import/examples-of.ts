import { mediaTypeOf, readablePathParams, type Degradation } from '@mandor/interop-core';
import {
    exampleOverrides,
    type HttpSend,
    type RequestExample,
    type SendableBody,
} from '@mandor/schema';

import type { BrunoExample, BrunoRow, BrunoSettings } from '../document/bruno-tree.js';
import { requestBodyOf } from './body-of.js';
import { cookiesOfHeaders } from './example-cookies.js';
import { queryOfUrl } from './query-of-url.js';
import { linesOf } from './request-lines.js';

const TYPE_OF_BODY = new Map([
    ['json', 'application/json'],
    ['xml', 'application/xml'],
    ['html', 'text/html'],
    ['text', 'text/plain'],
    ['binary', 'application/octet-stream'],
]);

type ExampleMapping = { example: RequestExample<SendableBody>; degradations: Degradation[] };

function isContentType({ name }: BrunoRow): boolean {
    return name.toLowerCase() === 'content-type';
}

/** The headers it answers with, as they came: the type and the cookies are read of them, not taken out. */
function headersOf(rows: readonly BrunoRow[]): Pick<RequestExample, 'headers'> {
    const named = rows.filter((row) => row.name.trim() !== '');

    return named.length === 0
        ? {}
        : { headers: named.map(({ name, value }): [string, string] => [name, value]) };
}

/** Of the request it answered, Mandor keeps what it changes of `parent`. */
function requestOf(
    example: BrunoExample,
    parent: HttpSend,
    settings: BrunoSettings | undefined,
): ExampleMapping {
    const answer = answerOf(example);

    if (example.request === undefined) {
        return { example: answer, degradations: [] };
    }

    const { url, headers, params, pathParams } = example.request;
    const body = requestBodyOf(example.request.body);
    const query = queryOfUrl(url, params, settings);
    const request = exampleOverrides(parent, {
        ...parent,
        query: linesOf(query.rows),
        headers: linesOf(headers),
        pathParams: readablePathParams(url, pathParams).pathParams,
        body: body.body,
        description: example.description === '' ? parent.description : example.description,
    });

    return {
        example: request === undefined ? answer : { ...answer, request },
        degradations: body.degradations,
    };
}

/** The media type the headers say, or the one the kind of the body says when they say none. */
function typeOf(headers: readonly BrunoRow[], bodyType: string): string {
    const said = mediaTypeOf(headers.find(isContentType)?.value ?? '');

    return said === '' ? (TYPE_OF_BODY.get(bodyType) ?? '') : said;
}

/** The cookies an answer sets are the `Set-Cookie` headers, as OpenCollection keeps no cookies. */
function answerOf({ name, status, headers, bodyType, body }: BrunoExample): RequestExample {
    const cookies = cookiesOfHeaders(headers);

    return {
        name: name === '' ? status : name,
        status: status === '' ? 'default' : status,
        contentType: typeOf(headers, bodyType),
        body,
        ...headersOf(headers),
        ...(cookies.length === 0 ? {} : { cookies }),
    };
}

/** The examples of a request as Mandor keeps them, and what could not come along. */
export function examplesOf(
    examples: readonly BrunoExample[],
    parent: HttpSend,
    settings?: BrunoSettings,
): { examples: RequestExample<SendableBody>[]; degradations: Degradation[] } {
    const mapped = examples.map((example) => requestOf(example, parent, settings));

    return {
        examples: mapped.map(({ example }) => example),
        degradations: mapped.flatMap(({ degradations }) => degradations),
    };
}
