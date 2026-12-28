import { responseCookieSchema, responseHeaderSchema } from '@mandor/schema';
import { z } from 'zod';

import { plainWordOf } from '../format/media-type-of.js';
import { saysCookie } from '../format/set-cookie.js';
import { isTransmissionHeader } from '../format/transmission-headers.js';
import { NO_PARTS, partsSchema, text } from './unkept-rows.js';

/** A saved answer: what it says, its cookies and headers, and what it changes of its request. */
export const exampleSchema = z
    .object({
        status: text,
        body: text,
        description: text,
        responseDescription: text,
        contentType: text,
        cookies: z
            .array(
                z.looseObject({
                    name: text,
                    sameSite: z.string().optional().catch(undefined),
                }),
            )
            .default([])
            .catch([]),
        headers: z.array(z.unknown()).default([]).catch([]),
        request: z.record(z.string(), z.unknown()).default({}).catch({}),
        schema: text,
    })
    .catch({
        status: '',
        body: '',
        description: '',
        responseDescription: '',
        contentType: '',
        cookies: [],
        headers: [],
        request: {},
        schema: '',
    })
    .transform(({ cookies, headers, request, ...said }) => ({
        ...said,
        cookies,
        said: saidOf(headers),
        overrides: request,
        request: partsSchema.catch(NO_PARTS).parse(request),
    }));

type Examples = { examples: z.output<typeof exampleSchema>[] };

/** A header of an answer, whichever way it is written; one that is none says nothing. */
const headerSchema = responseHeaderSchema.catch({ name: '', value: '' });

/**
 * What the headers of an example say themselves: the types they name, their `Set-Cookie` lines and
 * whether any only tells of one transmission.
 */
function saidOf(headers: readonly unknown[]): {
    types: string[];
    cookies: string[];
    transmission: boolean;
} {
    const rows = headers.map((header) => headerSchema.parse(header));
    const named = (name: string) => rows.filter((row) => row.name.toLowerCase() === name);

    return {
        types: named('content-type').map(({ value }) => value.trim().toLowerCase()),
        cookies: named('set-cookie').map(({ value }) => value),
        transmission: rows.some((row) => isTransmissionHeader(row.name)),
    };
}

/** Whether a line of the headers reads as the cookie, whole; one that does not read is unsaid. */
function isSaid(cookie: unknown, lines: readonly string[]): boolean {
    const read = responseCookieSchema.safeParse(cookie);

    return read.success && lines.some((line) => saysCookie(line, read.data));
}

/** The codes HTTP gives no body to. */
const BODYLESS = /^(?:204|304|1\d\d|1xx)$/iu;

/**
 * Whether an answer has something a document with one body per code has no place for: a body
 * under a code that carries none, or no body beside others of its code, which leaves it unnamed.
 */
function hasNoPlaceForABody({ examples }: Examples): boolean {
    return examples.some(({ status, body, schema }) => {
        const says = body !== '' || schema !== '';
        const shared = examples.filter((other) => other.status === status).length > 1;

        return BODYLESS.test(status) ? says : !says && shared;
    });
}

/** One test per detail of the saved answers of a request: whether any of them holds it. */
export const EXAMPLE_HOLDS = {
    cookieSameSite: ({ examples }: Examples) =>
        examples.some(({ cookies }) => cookies.some(({ sameSite }) => sameSite !== undefined)),
    exampleAuth: ({ examples }: Examples) =>
        examples.some(({ request }) => request.auth.type !== ''),
    exampleBodyless: hasNoPlaceForABody,
    exampleCookiesUnsaid: ({ examples }: Examples) =>
        examples.some(({ cookies, said }) =>
            cookies.some((cookie) => !isSaid(cookie, said.cookies)),
        ),
    exampleDescription: ({ examples }: Examples) =>
        examples.some(
            ({ description, responseDescription }) =>
                description !== '' || responseDescription !== '',
        ),
    exampleExtras: ({ examples }: Examples) =>
        examples.some(
            ({ cookies, overrides }) => cookies.length > 0 || Object.keys(overrides).length > 0,
        ),
    exampleSettings: ({ examples }: Examples) =>
        examples.some(({ request }) => Object.keys(request.settings).length > 0),
    exampleTransmission: ({ examples }: Examples) => examples.some(({ said }) => said.transmission),
    exampleTypeHeader: ({ examples }: Examples) =>
        examples.some(({ contentType, said }) =>
            said.types.some((type) => type !== contentType.trim().toLowerCase()),
        ),
    exampleTypeUnsaid: ({ examples }: Examples) =>
        examples.some(
            ({ contentType, said }) =>
                contentType !== '' &&
                said.types.length === 0 &&
                plainWordOf(contentType) === undefined,
        ),
};
