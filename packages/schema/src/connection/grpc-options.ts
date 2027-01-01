import { z } from 'zod';

import { slugSchema } from '../fields/slug-schema.js';
import { CONNECTION_MAXIMA } from './connection-maxima.js';
import { maximumMessageSizeKiBSchema } from './websocket-options.js';

/**
 * The settings a gRPC connection carries beside its url, named as the block of a gRPC request
 * names them. Every field stands alone: what is absent is the default.
 */
export type GrpcOptions = {
    /** Id of a definition kept in the workspace; without it, the server is asked for its own. */
    definition?: string | undefined;
    /** The `:authority` of every call, and the name the certificate is checked against. */
    authority?: string | undefined;
    /** Time the server has to end a call; without it there is no deadline. */
    deadlineMs?: number | undefined;
    /** Whether a message received writes the fields that hold their default. */
    includeDefaults?: boolean | undefined;
    /** How often the channel is pinged; without it, never. */
    keepaliveMs?: number | undefined;
    /** Largest message accepted, in KiB; a bigger one ends its call. */
    maximumMessageSizeKiB?: number | undefined;
    /** Whether a secure channel validates the server certificate. */
    verifyCertificate?: boolean | undefined;
};

const duration = z.number().int().positive();

export const grpcOptionsSchema = z.object({
    definition: slugSchema.optional(),
    authority: z.string().max(65_535).optional(),
    deadlineMs: duration.max(CONNECTION_MAXIMA.grpc.deadlineMs).optional(),
    includeDefaults: z.boolean().optional(),
    keepaliveMs: duration.max(CONNECTION_MAXIMA.grpc.keepaliveMs).optional(),
    maximumMessageSizeKiB: maximumMessageSizeKiBSchema.optional(),
    verifyCertificate: z.boolean().optional(),
}) satisfies z.ZodType<GrpcOptions>;
