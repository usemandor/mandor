import { z } from 'zod';

// What of OpenCollection the import reads. Every key is optional and may be empty, and what no
// one reads is dropped: a collection written by hand or by an older Bruno still opens. A test of
// types keeps each shape honest against the types that OpenCollection publishes.

const text = z.string().nullish();
const flag = z.boolean().nullish();

/** A description or a document: plain text, or text that says its own type. */
export const descriptionSchema = z
    .union([z.string(), z.object({ content: text, type: text })])
    .nullish();

const headerSchema = z.object({
    name: text,
    value: text,
    description: descriptionSchema,
    disabled: flag,
});
const paramSchema = headerSchema.extend({ type: text });

/** A field of a form: a text, or a file when `type` says so (and then the value is its path). */
export const formEntrySchema = z.object({
    name: text,
    value: z.union([z.string(), z.array(z.string())]).nullish(),
    type: text,
    contentType: text,
    description: descriptionSchema,
    disabled: flag,
});

/** One file a `file` body can send; the one marked `selected` is the one that goes. */
export const fileVariantSchema = z.object({ filePath: text, selected: flag });

const bodySchema = z.object({
    type: text,
    data: z.union([z.string(), z.array(z.unknown())]).nullish(),
});

const graphqlBodySchema = z.object({ query: text, variables: text });

/** A body, or the list of bodies a request offers, one of them marked `selected`. */
const bodiesSchema = z
    .union([bodySchema, z.array(z.object({ selected: flag, body: bodySchema.nullish() }))])
    .nullish();

const graphqlBodiesSchema = z
    .union([
        graphqlBodySchema,
        z.array(z.object({ selected: flag, body: graphqlBodySchema.nullish() })),
    ])
    .nullish();

/** A parameter added to a request of the oauth2 flow. */
const parameterSchema = z.object({ name: text, value: text, placement: text });

/** `inherit`, or a scheme with the fields of every one: the `type` says which are meant. */
export const authSchema = z
    .union([
        z.literal('inherit'),
        z.object({
            type: z.string(),
            username: text,
            password: text,
            token: text,
            key: text,
            value: text,
            placement: text,
            accessKeyId: text,
            secretAccessKey: text,
            sessionToken: text,
            service: text,
            region: text,
            flow: text,
            accessTokenUrl: text,
            authorizationUrl: text,
            callbackUrl: text,
            scope: text,
            credentials: z
                .object({ clientId: text, clientSecret: text, placement: text })
                .nullish(),
            pkce: z.object({ disabled: flag }).nullish(),
            additionalParameters: z
                .object({
                    authorizationRequest: z.array(parameterSchema).nullish(),
                    accessTokenRequest: z.array(parameterSchema).nullish(),
                    refreshTokenRequest: z.array(parameterSchema).nullish(),
                })
                .nullish(),
        }),
    ])
    .nullish();

/** A variable; its value is a text, a typed value or a list of variants, so it stays loose. */
export const variableSchema = z.object({
    name: text,
    value: z.unknown().optional(),
    disabled: flag,
    secret: flag,
});

const detailsShape = {
    method: text,
    url: text,
    headers: z.array(headerSchema).nullish(),
    params: z.array(paramSchema).nullish(),
    auth: authSchema,
};

export const httpSchema = z.object({ ...detailsShape, body: bodiesSchema });

export const graphqlSchema = z.object({ ...detailsShape, body: graphqlBodiesSchema });

/** A gRPC call: where it goes, its method, its headers and the message or messages it saves. */
export const grpcSchema = z.object({
    url: text,
    method: text,
    metadata: z.array(headerSchema).nullish(),
    message: z
        .union([z.string(), z.array(z.object({ title: text, selected: flag, message: text }))])
        .nullish(),
    auth: authSchema,
});

const messageSchema = z.object({ type: text, data: text });

/** A saved message, or the variants of one, each titled and one of them marked `selected`. */
const messagesSchema = z
    .union([
        messageSchema,
        z.array(z.object({ title: text, selected: flag, message: messageSchema.nullish() })),
    ])
    .nullish();

export const websocketSchema = z.object({
    url: text,
    headers: z.array(headerSchema).nullish(),
    message: messagesSchema,
    auth: authSchema,
});

/** The scripts of a level or a request: one per kind, before the request, after the response, tests… */
const scriptsSchema = z.array(z.object({ type: text, code: text })).nullish();

export type OcScripts = z.output<typeof scriptsSchema>;

/** What a collection and a folder say for the requests under them. */
const requestDefaultsSchema = z.object({
    headers: z.array(headerSchema).nullish(),
    auth: authSchema,
    variables: z.array(variableSchema).nullish(),
    scripts: scriptsSchema,
    actions: z.unknown().optional(),
});

const infoSchema = z.object({
    name: text,
    description: descriptionSchema,
    summary: text,
    type: text,
    seq: z.number().nullish(),
    tags: z.array(z.string()).nullish(),
});

/** An item of the collection before it is told apart: a request, a folder or something else. */
export const itemSchema = z.object({
    info: infoSchema.nullish(),
    http: httpSchema.nullish(),
    graphql: graphqlSchema.nullish(),
    grpc: grpcSchema.nullish(),
    websocket: websocketSchema.nullish(),
    items: z.array(z.unknown()).nullish(),
    request: requestDefaultsSchema.nullish(),
    runtime: z
        .object({
            variables: z.array(variableSchema).nullish(),
            scripts: scriptsSchema,
            assertions: z.unknown().optional(),
            actions: z.unknown().optional(),
        })
        .nullish(),
    settings: z.unknown().optional(),
    examples: z.unknown().optional(),
    docs: descriptionSchema,
    type: text,
    script: text,
    code: text,
});

export const environmentSchema = z.object({
    name: text,
    variables: z.array(variableSchema).nullish(),
});

export const collectionSchema = z.object({
    opencollection: text,
    info: infoSchema.nullish(),
    config: z.object({ environments: z.array(environmentSchema).nullish() }).nullish(),
    request: requestDefaultsSchema.nullish(),
    items: z.array(z.unknown()).nullish(),
    docs: descriptionSchema,
});
