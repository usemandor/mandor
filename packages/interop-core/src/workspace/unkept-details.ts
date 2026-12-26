import { responseCookieSchema } from '@mandor/schema';
import { z } from 'zod';

import { plainWordOf } from '../format/media-type-of.js';
import { isUnreadableSchema } from '../format/parsed-schema.js';
import { saysCookie } from '../format/set-cookie.js';
import type { OutlineLoss } from './outline-kind.js';

/**
 * What a request holds that a format may have no place for, each one a thing the format either
 * keeps or loses: a row of a table has a description, a type and whether the document asks for
 * it; an auth has a prefix and a place; and so on.
 */
const REQUEST_DETAILS = [
    'authAws',
    'authCookie',
    'authDigest',
    'authOauth',
    'authPlace',
    'authPrefix',
    'authValues',
    'bodyFile',
    'cookieSameSite',
    'exampleAuth',
    'exampleCookiesUnsaid',
    'exampleExtras',
    'exampleSettings',
    'exampleTypeUnsaid',
    'formFieldDetails',
    'graphqlSchema',
    'lineDescription',
    'lineMeta',
    'lineRequired',
    'lineSchema',
    'operationName',
    'pathParamDescription',
    'pathParamOff',
    'rowsOnOff',
    'schemaUnreadable',
] as const;

type RequestDetail = (typeof REQUEST_DETAILS)[number];

/** What a format says of each detail it loses. A detail not named here is kept. */
export type LostDetails = Partial<Record<RequestDetail, OutlineLoss>>;

/** What a table row says beyond its key and value; one that does not read says nothing. */
const lineSchema = z
    .object({
        enabled: z.boolean().default(true).catch(true),
        description: z.string().default('').catch(''),
        meta: z.unknown().optional(),
        required: z.boolean().optional().catch(undefined),
        schema: z.string().default('').catch(''),
        kind: z.string().optional().catch(undefined),
    })
    .catch({ enabled: true, description: '', schema: '' });

const linesSchema = z.array(lineSchema).default([]).catch([]);

const text = z.string().default('').catch('');

/** What a request, or what an example changes of it, holds of what formats lose. */
const partsSchema = z.object({
    query: linesSchema,
    headers: linesSchema,
    pathParams: linesSchema,
    body: z.object({ type: text, fields: linesSchema }).catch({ type: '', fields: [] }),
    auth: z.object({ type: text, in: text, prefix: text }).catch({ type: '', in: '', prefix: '' }),
    graphql: z.object({ operationName: text }).catch({ operationName: '' }),
    settings: z.record(z.string(), z.unknown()).catch({}),
});

type Parts = z.output<typeof partsSchema>;

const NO_PARTS: Parts = {
    query: [],
    headers: [],
    pathParams: [],
    body: { type: '', fields: [] },
    auth: { type: '', in: '', prefix: '' },
    graphql: { operationName: '' },
    settings: {},
};

/** A saved answer: its cookies and headers, and what it changes of the request it answers. */
const exampleSchema = z
    .object({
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
    .catch({ contentType: '', cookies: [], headers: [], request: {}, schema: '' })
    .transform(({ contentType, cookies, headers, request, schema }) => ({
        contentType,
        cookies,
        headers,
        said: saidOf(headers),
        overrides: request,
        request: partsSchema.catch(NO_PARTS).parse(request),
        schema,
    }));

/** A header of an answer as a name and a value; one that is no pair says nothing. */
const pairSchema = z.tuple([z.string(), z.string()]).catch(['', '']);

/** What the headers of an example say themselves: whether they name its type, and their `Set-Cookie` lines. */
function saidOf(headers: readonly unknown[]): { type: boolean; cookies: string[] } {
    const pairs = headers.map((header) => pairSchema.parse(header));
    const named = (name: string) => pairs.filter(([key]) => key.toLowerCase() === name);

    return {
        type: named('content-type').length > 0,
        cookies: named('set-cookie').map(([, line]) => line),
    };
}

/** Whether a line of the headers reads as the cookie, whole; one that does not read is unsaid. */
function isSaid(cookie: unknown, lines: readonly string[]): boolean {
    const read = responseCookieSchema.safeParse(cookie);

    return read.success && lines.some((line) => saysCookie(line, read.data));
}

const requestSchema = z
    .object({
        bodySchema: text,
        schema: text,
        examples: z.array(exampleSchema).default([]).catch([]),
    })
    .and(partsSchema);

type Held = z.output<typeof requestSchema>;

type Line = z.output<typeof lineSchema>;

/** Every row of every table a request, or an example of it, keeps. */
function linesOf({ query, headers, pathParams, body }: Parts): Line[] {
    return [...query, ...headers, ...pathParams, ...body.fields];
}

/** The request as it is, and the changes each example makes to it. */
function partsOf(held: Held): Parts[] {
    return [held, ...held.examples.map(({ request }) => request)];
}

function someLine(held: Held, hasIt: (line: Line) => boolean): boolean {
    return partsOf(held).some((parts) => linesOf(parts).some(hasIt));
}

/** Whether a field of a form says anything beside its name and its value, or is switched off. */
function hasFieldDetails(field: Line): boolean {
    return (
        field.description !== '' ||
        field.meta !== undefined ||
        field.schema !== '' ||
        field.required !== undefined ||
        !field.enabled ||
        field.kind === 'file'
    );
}

/** Every JSON Schema the request keeps as text: of its body, of its answers and of its rows. */
function schemaTextsOf(held: Held): string[] {
    const rows = partsOf(held).flatMap(linesOf);

    return [held.bodySchema, ...[...held.examples, ...rows].map(({ schema }) => schema)];
}

/** One test per detail: whether the request holds it. */
const HOLDS: Readonly<Record<RequestDetail, (held: Held) => boolean>> = {
    authAws: (held) => held.auth.type === 'awsv4',
    authDigest: (held) => held.auth.type === 'digest',
    authCookie: (held) => partsOf(held).some(({ auth }) => auth.in === 'cookie'),
    authOauth: (held) => held.auth.type.startsWith('oauth2'),
    authPlace: (held) => partsOf(held).some(({ auth }) => auth.in === 'subprotocol'),
    authPrefix: (held) => partsOf(held).some(({ auth }) => auth.prefix !== ''),
    authValues: (held) => held.auth.type !== '' && held.auth.type !== 'none',
    bodyFile: (held) => held.body.type === 'binary',
    cookieSameSite: (held) =>
        held.examples.some(({ cookies }) => cookies.some(({ sameSite }) => sameSite !== undefined)),
    exampleAuth: (held) => held.examples.some(({ request }) => request.auth.type !== ''),
    exampleCookiesUnsaid: (held) =>
        held.examples.some(({ cookies, said }) =>
            cookies.some((cookie) => !isSaid(cookie, said.cookies)),
        ),
    exampleExtras: (held) =>
        held.examples.some(
            ({ cookies, headers, overrides }) =>
                cookies.length > 0 || headers.length > 0 || Object.keys(overrides).length > 0,
        ),
    exampleSettings: (held) =>
        held.examples.some(({ request }) => Object.keys(request.settings).length > 0),
    exampleTypeUnsaid: (held) =>
        held.examples.some(
            ({ contentType, said }) =>
                contentType !== '' && !said.type && plainWordOf(contentType) === undefined,
        ),
    formFieldDetails: (held) => held.body.fields.some(hasFieldDetails),
    graphqlSchema: (held) => held.schema !== '',
    lineDescription: (held) => someLine(held, ({ description }) => description !== ''),
    lineMeta: (held) => someLine(held, ({ meta }) => meta !== undefined),
    lineRequired: (held) => someLine(held, ({ required }) => required !== undefined),
    lineSchema: (held) => someLine(held, ({ schema }) => schema !== ''),
    operationName: (held) => partsOf(held).some(({ graphql }) => graphql.operationName !== ''),
    pathParamDescription: (held) =>
        partsOf(held).some(({ pathParams }) =>
            pathParams.some(({ description }) => description !== ''),
        ),
    pathParamOff: (held) =>
        partsOf(held).some(({ pathParams }) => pathParams.some(({ enabled }) => !enabled)),
    rowsOnOff: (held) =>
        [...held.query, ...held.headers].some(
            ({ enabled, required }) => enabled !== (required === true),
        ),
    schemaUnreadable: (held) => schemaTextsOf(held).some(isUnreadableSchema),
};

/** What the format says of the details of a row: by what it says of schemas, and of each detail. */
export function lostDetailsOf(
    request: { schemas?: OutlineLoss | undefined; lost?: LostDetails | undefined } | undefined,
): LostDetails {
    const ofSchemas = request?.schemas === undefined ? {} : { lineSchema: request.schemas };

    return { ...ofSchemas, ...request?.lost };
}

/**
 * What the format loses of a request that holds the details it names. `fields` is the request as
 * the item keeps it, before it is told as the request it sends.
 */
export function detailLossesOf(
    fields: Record<string, unknown>,
    lost: LostDetails,
): (OutlineLoss | undefined)[] {
    const held = requestSchema.parse(fields);

    return REQUEST_DETAILS.filter(
        (detail) => lost[detail] !== undefined && HOLDS[detail](held),
    ).map((detail) => lost[detail]);
}
