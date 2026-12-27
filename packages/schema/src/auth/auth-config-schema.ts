import { z } from 'zod';

import type { AuthConfig, ConcreteAuth } from './auth-config.js';
import { API_KEY_PLACEMENTS } from './api-key-placement.js';

const inheritAuthSchema = z.object({ inherit: z.literal(true) });

const noAuthSchema = z.object({ type: z.literal('none') });

const basicAuthSchema = z.object({
    type: z.literal('basic'),
    username: z.string(),
    password: z.string(),
});

const bearerAuthSchema = z.object({
    type: z.literal('bearer'),
    token: z.string(),
    prefix: z.string().optional(),
});

const apiKeyAuthSchema = z.object({
    type: z.literal('apikey'),
    // The name travels as a header name, a query key or a cookie name: no spaces, no colon.
    name: z.string().regex(/^[^\s:]+$/),
    value: z.string(),
    in: z.enum(API_KEY_PLACEMENTS),
});

const digestAuthSchema = z.object({
    type: z.literal('digest'),
    username: z.string(),
    password: z.string(),
});

const awsSigV4AuthSchema = z.object({
    type: z.literal('awsv4'),
    accessKeyId: z.string(),
    secretAccessKey: z.string(),
    region: z.string().optional(),
    service: z.string().optional(),
    sessionToken: z.string().optional(),
});

const clientCredentialsSchema = z.object({
    type: z.literal('oauth2-client-credentials'),
    tokenUrl: z.string(),
    clientId: z.string(),
    clientSecret: z.string(),
    clientAuth: z.enum(['basic', 'body']),
    scope: z.string().optional(),
    audience: z.string().optional(),
});

/**
 * The port the loopback server of a code flow listens on: below 1024 it needs privileges, above
 * 65535 it does not exist.
 */
export const redirectPortSchema = z.number().int().min(1024).max(65535);

const codePkceSchema = z.object({
    type: z.literal('oauth2-code-pkce'),
    authorizationUrl: z.string(),
    tokenUrl: z.string(),
    clientId: z.string(),
    clientSecret: z.string().optional(),
    scope: z.string().optional(),
    redirectPort: redirectPortSchema.optional(),
});

/** One concrete scheme: what a level says when it decides, and never `inherit`. */
export const concreteAuthSchema = z.discriminatedUnion('type', [
    noAuthSchema,
    basicAuthSchema,
    bearerAuthSchema,
    apiKeyAuthSchema,
    digestAuthSchema,
    awsSigV4AuthSchema,
    clientCredentialsSchema,
    codePkceSchema,
]) satisfies z.ZodType<ConcreteAuth>;

/**
 * One level of the auth chain as the file carries it: inherit, or one concrete scheme. A key no
 * scheme lists is left out, as anywhere else in a file, so a later release that adds one still
 * reads; a level that says it inherits inherits, whatever else it carries.
 */
export const authConfigSchema = z.union([
    inheritAuthSchema,
    concreteAuthSchema,
]) satisfies z.ZodType<AuthConfig>;

function said({ path, message }: { path: PropertyKey[]; message: string }): string {
    return path.length === 0 ? message : `${path.map(String).join('.')}: ${message}`;
}

/**
 * The auth a writer that is no person at a form sends, an agent over MCP: a key no scheme lists
 * is a typo to tell it, not a later release to leave alone, and a level that inherits says only
 * that. What it writes is then read like any file, with `authConfigSchema`. A misspelt field
 * leaves the right one missing too, which the union would answer with a bare «invalid»: it says
 * what the schemes said instead, the stray key among it.
 */
export const agentAuthConfigSchema = z.union(
    [
        inheritAuthSchema.strict(),
        z.discriminatedUnion('type', [
            noAuthSchema.strict(),
            basicAuthSchema.strict(),
            bearerAuthSchema.strict(),
            apiKeyAuthSchema.strict(),
            digestAuthSchema.strict(),
            awsSigV4AuthSchema.strict(),
            clientCredentialsSchema.strict(),
            codePkceSchema.strict(),
        ]),
    ],
    { error: ({ errors }) => errors.at(-1)?.map(said).join(', ') },
) satisfies z.ZodType<AuthConfig>;
