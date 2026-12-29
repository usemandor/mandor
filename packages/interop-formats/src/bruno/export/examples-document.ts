import { plainWordOf, saysCookie, setCookieOf, type FormatDocument } from '@mandor/interop-core';
import {
    answeredExamples,
    exampleRequest,
    type RequestExample,
    type ResponseHeader,
    type HttpSend,
    type SendableBody,
} from '@mandor/schema';

import { bodyDocumentOf } from './body-document.js';
import { requestPartOf } from './request-part.js';

/** The kinds of body an example has a word for, by what its type says; a text otherwise. */
const BODY_TYPES = ['json', 'xml', 'html'] as const;

function bodyTypeOf(contentType: string): (typeof BODY_TYPES)[number] | 'text' {
    return BODY_TYPES.find((word) => contentType.includes(word)) ?? 'text';
}

/** The headers of the answer that are named `name`, whatever their case. */
function headersNamed(headers: readonly ResponseHeader[], name: string): string[] {
    return headers.filter((row) => row.name.toLowerCase() === name).map((row) => row.value);
}

/**
 * The headers of the answer as it came, then what they leave unsaid: a type the kind of the body
 * does not say alone, and each cookie no `Set-Cookie` header of the answer reads as, whole.
 * OpenCollection keeps no cookies of a response: a header is the only way one goes.
 */
function answerHeadersOf({
    contentType,
    headers = [],
    cookies = [],
}: RequestExample<SendableBody>) {
    const says = headersNamed(headers, 'content-type').length > 0;
    const plain = contentType === '' || plainWordOf(contentType) === bodyTypeOf(contentType);
    const set = headersNamed(headers, 'set-cookie');

    return [
        ...(plain || says ? [] : [{ name: 'Content-Type', value: contentType }]),
        ...headers.map(({ name, value }) => ({ name, value })),
        ...cookies
            .filter((cookie) => !set.some((line) => saysCookie(line, cookie)))
            .map((cookie) => ({ name: 'Set-Cookie', value: setCookieOf(cookie) })),
    ];
}

/** The request an example was saved with, when it says one; an HTTP example has no query body. */
function requestDocumentOf(
    request: HttpSend,
    example: RequestExample<SendableBody>,
): FormatDocument {
    if (example.request === undefined) {
        return {};
    }

    const sent = exampleRequest(request, example);
    const { kind, body } = bodyDocumentOf(sent.body);
    const sendable = [body].filter((each) => each !== undefined && kind === 'http');

    return {
        request: {
            ...requestPartOf(sent),
            ...(sendable.length === 0 ? {} : { body: sendable[0] }),
        },
        ...(example.request.description === undefined
            ? {}
            : { description: example.request.description }),
    };
}

/**
 * The examples of a request as OpenCollection keeps them. The schema an example answers to has no
 * place there, nor does a status that is not a number, which leaves the status unsaid.
 */
export function examplesDocumentOf(request: HttpSend): FormatDocument {
    const examples = answeredExamples(request.examples);

    if (examples.length === 0) {
        return {};
    }

    return {
        examples: examples.map((example) => {
            const code = Number.parseInt(example.status, 10);

            return {
                name: example.name,
                ...requestDocumentOf(request, example),
                response: {
                    ...(Number.isNaN(code) ? {} : { status: code }),
                    headers: answerHeadersOf(example),
                    body: { type: bodyTypeOf(example.contentType), data: example.body },
                },
            };
        }),
    };
}
