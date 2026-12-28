import { z } from 'zod';

import { isUnreadableSchema } from '../format/parsed-schema.js';
import type { OutlineLoss } from './outline-kind.js';
import { holdsUnsaidHeader, isParameterHeader } from './unkept-headers.js';
import { EXAMPLE_HOLDS, exampleSchema } from './unkept-examples.js';
import { type Line, type Parts, partsSchema, text } from './unkept-rows.js';
import { holdsUnwrittenExample } from './unkept-unresolved.js';
import { holdsNameApart, holdsRewrittenBody } from './unkept-written.js';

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
    'bodyOptional',
    'bodyText',
    'cookieSameSite',
    'exampleAuth',
    'exampleBodyless',
    'exampleCookiesUnsaid',
    'exampleDescription',
    'exampleExtras',
    'exampleSettings',
    'exampleTransmission',
    'exampleTypeHeader',
    'exampleTypeUnsaid',
    'fileFieldContentType',
    'formFieldUnsaid',
    'graphqlSchema',
    'headerNotParameter',
    'lineDescription',
    'lineExplode',
    'lineMeta',
    'lineRequired',
    'lineSchema',
    'operationId',
    'operationName',
    'pathParamDescription',
    'pathParamOff',
    'repeatedNameApart',
    'rowsOnOff',
    'schemaUnreadable',
    'summary',
    'unresolvedExample',
] as const;

type RequestDetail = (typeof REQUEST_DETAILS)[number];

/** What a format says of each detail it loses. A detail not named here is kept. */
export type LostDetails = Partial<Record<RequestDetail, OutlineLoss>>;

const requestSchema = z
    .object({
        bodyRequired: z.boolean().optional().catch(undefined),
        bodySchema: text,
        url: text,
        schema: text,
        summary: text,
        operationId: text,
        examples: z.array(exampleSchema).default([]).catch([]),
    })
    .and(partsSchema);

type Held = z.output<typeof requestSchema>;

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

/**
 * Whether a schema of the form cannot say what a field holds: the value of one switched off, the
 * file a field names, and, when the request writes the schema, what the field says of itself
 * beside it.
 */
function isUnsaidField(field: Line, hasSchema: boolean): boolean {
    const saysOfItself =
        field.description !== '' ||
        field.meta !== undefined ||
        field.schema !== '' ||
        field.required !== undefined;

    const notSent = !field.enabled || field.kind === 'file';

    return (notSent && field.value !== '') || (hasSchema && saysOfItself);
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
    bodyOptional: (held) => held.bodyRequired === false,
    bodyText: holdsRewrittenBody,
    ...EXAMPLE_HOLDS,
    fileFieldContentType: (held) =>
        held.body.fields.some(({ kind, contentType }) => kind === 'file' && contentType !== ''),
    formFieldUnsaid: (held) =>
        held.body.fields.some((field) => isUnsaidField(field, held.bodySchema !== '')),
    graphqlSchema: (held) => held.schema !== '',
    headerNotParameter: holdsUnsaidHeader,
    lineDescription: (held) => someLine(held, ({ description }) => description !== ''),
    lineExplode: (held) => someLine(held, ({ explode }) => explode === true),
    lineMeta: (held) => someLine(held, ({ meta }) => meta !== undefined),
    lineRequired: (held) => someLine(held, ({ required }) => required !== undefined),
    lineSchema: (held) => someLine(held, ({ schema }) => schema !== ''),
    operationId: (held) => held.operationId !== '',
    operationName: (held) => partsOf(held).some(({ graphql }) => graphql.operationName !== ''),
    pathParamDescription: (held) =>
        partsOf(held).some(({ pathParams }) =>
            pathParams.some(({ description }) => description !== ''),
        ),
    pathParamOff: (held) =>
        partsOf(held).some(({ pathParams }) => pathParams.some(({ enabled }) => !enabled)),
    repeatedNameApart: holdsNameApart,
    rowsOnOff: (held) =>
        [...held.query, ...held.headers.filter(isParameterHeader)].some(
            ({ enabled, required }) => enabled !== (required === true),
        ),
    schemaUnreadable: (held) => schemaTextsOf(held).some(isUnreadableSchema),
    summary: (held) => held.summary !== '',
    unresolvedExample: holdsUnwrittenExample,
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
