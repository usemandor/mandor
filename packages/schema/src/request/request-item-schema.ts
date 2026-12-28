import { z } from 'zod';

import { authConfigSchema } from '../auth/auth-config-schema.js';
import { graphqlBlockSchema } from '../graphql/graphql-block.js';
import { requestScriptsSchema } from '../script/own-scripts-schema.js';
import { bodyFilePathSchema } from './body-file-path-schema.js';
import { localFileSchema } from './local-file.js';
import { entityNameSchema } from '../fields/entity-name-schema.js';
import { responseCookieSchema } from '../response/http-response.js';
import { responseHeaderSchema, writtenResponseHeaderSchema } from '../response/response-header.js';
import { METHOD_PATTERN } from './request-methods.js';
import { keyValueMetaSchema } from './request-line-meta.js';
import type {
    RequestExample,
    RequestExampleOverrides,
    ResponseExample,
} from './request-example.js';
import type { RequestItem } from './request-item.js';
import type { RequestLine } from './request-line.js';
import { HTTP_VERSIONS, TLS_VERSIONS, type RequestSettingsOverrides } from './request-settings.js';

/** One line as it is read: an empty key is a row half typed, and the writer takes it out. */
export const requestLineSchema = z.object({
    key: z.string(),
    value: z.string(),
    enabled: z.boolean().default(true),
    bare: z.boolean().optional(),
    schema: z.string().optional(),
    required: z.boolean().optional(),
    description: z.string().optional(),
    meta: keyValueMetaSchema.optional(),
    explode: z.boolean().optional(),
}) satisfies z.ZodType<RequestLine>;

/** The validators of the settings, each without its default, for whoever names only some of them. */
export const timeoutMsSchema = z.number().int().positive();
export const maxRedirectsSchema = z.number().int().nonnegative();
/** The largest response a setting may ask to keep, in MiB; the field stops there too. */
export const MAX_RESPONSE_SIZE_MIB = 1_048_576;
const httpVersionSchema = z.enum(HTTP_VERSIONS);
const tlsVersionSchema = z.enum(TLS_VERSIONS);

/**
 * What every request was written with before the defaults moved to the app: the four settings,
 * each at its old default. A block that says exactly that is a request nobody touched, and it
 * reads as one that keeps nothing of its own — so it follows the app like a new one does.
 */
const UNTOUCHED_SETTINGS = {
    followRedirects: true,
    maxRedirects: 5,
    timeoutMs: 30000,
    validateTls: true,
};

function withoutUntouched(value: unknown): unknown {
    const untouched =
        typeof value === 'object' &&
        value !== null &&
        JSON.stringify(Object.fromEntries(Object.entries(value).sort())) ===
            JSON.stringify(UNTOUCHED_SETTINGS);

    return untouched ? {} : value;
}

/** The settings a request names, each one optional: what a file writes, before the old block is read. */
export const requestSettingsFieldsSchema = z.object({
    timeoutMs: timeoutMsSchema.optional(),
    followRedirects: z.boolean().optional(),
    maxRedirects: maxRedirectsSchema.optional(),
    keepMethodOnRedirect: z.boolean().optional(),
    encodeUrl: z.boolean().optional(),
    validateTls: z.boolean().optional(),
    httpVersion: httpVersionSchema.optional(),
    useCookieJar: z.boolean().optional(),
    followAuthorizationOnRedirect: z.boolean().optional(),
    maxResponseSizeMiB: z.number().int().nonnegative().max(MAX_RESPONSE_SIZE_MIB).optional(),
    tlsMinVersion: tlsVersionSchema.optional(),
    tlsMaxVersion: tlsVersionSchema.optional(),
    tlsCiphers: z.string().max(4096).optional(),
});

export const requestSettingsSchema = z.preprocess(
    withoutUntouched,
    requestSettingsFieldsSchema,
) satisfies z.ZodType<RequestSettingsOverrides>;

/** What a method may look like, as a validator: the one field `method` of the request uses. */
export const requestMethodSchema = z.string().regex(METHOD_PATTERN);

export const requestBodySchema = z.discriminatedUnion('type', [
    z.object({ type: z.literal('none') }),
    z.object({
        type: z.enum(['json', 'text', 'xml']),
        content: z.string().default(''),
    }),
    z.object({
        type: z.literal('urlencoded'),
        fields: z.array(requestLineSchema).default([]),
    }),
    z.object({
        type: z.literal('form'),
        fields: z.array(
            requestLineSchema.extend({
                kind: z.enum(['text', 'file']).default('text'),
                contentType: z.string().optional(),
                local: localFileSchema.optional(),
            }),
        ),
    }),
    z.object({
        type: z.literal('binary'),
        /** Empty while no file of the repo is named: none is chosen, or it is one of this machine. */
        file: z.union([bodyFilePathSchema, z.literal('')]).default(''),
        local: localFileSchema.optional(),
    }),
]);

/** What an example changes of its request: absent is inherited, so nothing here has a default. */
export const requestExampleOverridesSchema = z.object({
    query: z.array(requestLineSchema).optional(),
    headers: z.array(requestLineSchema).optional(),
    pathParams: z.array(requestLineSchema).optional(),
    body: requestBodySchema.optional(),
    graphql: graphqlBlockSchema.optional(),
    auth: authConfigSchema.optional(),
    settings: requestSettingsSchema.optional(),
    description: z.string().optional(),
}) satisfies z.ZodType<RequestExampleOverrides>;

const responseHead = {
    name: z.string(),
    status: z.string(),
    contentType: z.string(),
    body: z.string(),
    description: z.string().optional(),
    responseDescription: z.string().optional(),
    headers: z.array(responseHeaderSchema).optional(),
    cookies: z.array(responseCookieSchema).optional(),
};

const responseShape = z.string().optional();

/** The headers of a response as a file may hold them, for a schema that rewrites nothing. */
export const writtenResponseHeaders = {
    headers: z.array(writtenResponseHeaderSchema).optional(),
};

/** A response as a collection or a folder keeps it for every request below. */
export const responseExampleSchema = z.object({
    ...responseHead,
    schema: responseShape,
}) satisfies z.ZodType<ResponseExample>;

export const requestExampleSchema = z.object({
    ...responseHead,
    request: requestExampleOverridesSchema.optional(),
    schema: responseShape,
}) satisfies z.ZodType<RequestExample>;

/** The fields of a request before the old schemas move into its examples; a GraphQL request shares most. */
export const requestItemFields = z.object({
    name: entityNameSchema,
    method: requestMethodSchema.default('GET'),
    url: z.string().default(''),
    query: z.array(requestLineSchema).default([]),
    headers: z.array(requestLineSchema).default([]),
    pathParams: z.array(requestLineSchema).default([]),
    body: requestBodySchema.default({ type: 'none' }),
    bodySchema: z.string().optional(),
    bodyRequired: z.boolean().optional(),
    examples: z.array(requestExampleSchema).default([]),
    notInheritedResponses: z
        .array(z.string())
        .optional()
        .meta({
            description:
                'The status codes of the responses of the collection and folders above that this ' +
                'request does not take.',
        }),
    /** Where files written before the example owned its schema kept one per status. */
    responseSchemas: z.record(z.string(), z.string()).optional(),
    settings: requestSettingsSchema.default({}),
    description: z.string().optional(),
    auth: authConfigSchema.optional(),
    scripts: requestScriptsSchema.optional(),
});

/** A request as read, with the map of schemas an old file kept beside its examples. */
type WithOldSchemas = {
    examples: RequestExample[];
    responseSchemas?: Record<string, string> | undefined;
};

/**
 * An old file kept one schema per status beside its examples: each example without one of its
 * own takes the one of its status, and the map leaves. A schema no example wore described no
 * answer anybody could see, and leaves with it.
 */
export function withExampleSchemas<T extends WithOldSchemas>({
    responseSchemas,
    ...request
}: T): Omit<T, 'responseSchemas'> {
    if (responseSchemas === undefined) {
        return request;
    }

    const examples = request.examples.map((example) => {
        const schema = example.schema ?? responseSchemas[example.status];

        return schema === undefined ? example : { ...example, schema };
    });

    return { ...request, examples };
}

/**
 * The request as one flat record, envelope name included. URL and lines may be empty: absent
 * says nobody wrote them yet, and the writer takes the empty ones out of the file.
 */
export const requestItemSchema = requestItemFields.transform(
    withExampleSchemas,
) satisfies z.ZodType<RequestItem>;
