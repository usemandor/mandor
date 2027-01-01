import { z } from 'zod';

import { slugSchema } from '../fields/slug-schema.js';

/**
 * A gRPC call as a person writes it: the method, its message as JSON text, and what this request
 * decided for the call. Whatever is absent follows the defaults of the app.
 */
export type GrpcBlock = {
    /** `package.Service/Method`; empty while none is picked. */
    method: string;
    /** The message as JSON text, variables included. */
    message: string;
    /** Id of a definition kept in the workspace; without it, the server is asked for its own. */
    definition?: string | undefined;
    /** The `:authority` of the call, and the name its certificate is checked against. */
    authority?: string | undefined;
    /** Time the server has to answer; without it there is no deadline. */
    deadlineMs?: number | undefined;
    /** Time to wait for the connection. */
    connectTimeoutMs?: number | undefined;
    /** Whether the answer writes the fields that hold their default; it does unless turned off. */
    includeDefaults?: boolean | undefined;
    /** How often the connection is pinged; without it, never. */
    keepaliveMs?: number | undefined;
};

const durationSchema = z.number().int().positive();

export const grpcBlockSchema = z.object({
    method: z.string().default(''),
    message: z.string().default(''),
    definition: slugSchema.optional(),
    authority: z.string().optional(),
    deadlineMs: durationSchema.optional(),
    connectTimeoutMs: durationSchema.optional(),
    includeDefaults: z.boolean().optional(),
    keepaliveMs: durationSchema.optional(),
}) satisfies z.ZodType<GrpcBlock>;
