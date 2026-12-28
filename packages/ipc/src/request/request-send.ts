import {
    collectionPathSchema,
    type HttpResponse,
    httpResponseSchema,
    sendableItemSchema,
    slugSchema,
} from '@mandor/schema';
import { z } from 'zod';

import type { Err, Ok } from '../result/result.js';
import { resultSchema } from '../result/result-schema.js';

/**
 * Sends the request the window shows. It travels as written on screen, `{{var}}` included, and
 * main resolves it against the environment: reading it from disk would lose the last
 * milliseconds of an edit still waiting to be written, and taking it resolved from the renderer
 * would let the part of Mandor a stranger can reach choose the url that gets dialed.
 * `itemPath` is where the request lives in its collection: the history files the send under it,
 * and the auth inherits from the folders above it. A request saved nowhere yet has none: it is
 * filed under no request and inherits only from the workspace. The request carries its kind, as
 * its file does: a request of HTTP or a GraphQL request, and main never guesses which.
 */
export const requestSendRequestSchema = z
    .object({
        sendId: z.uuid(),
        workspaceId: slugSchema,
        itemPath: collectionPathSchema.nullable(),
        environmentId: slugSchema.nullable(),
        request: sendableItemSchema,
        /** Sends without running its scripts; what scripts set before still resolves. */
        skipScripts: z.boolean().optional(),
    })
    .strict();

const [answered, refused] = resultSchema(httpResponseSchema).options;

export const requestSendResultSchema = z.discriminatedUnion('ok', [
    answered,
    refused.extend({ response: httpResponseSchema.optional() }),
]);

/**
 * How a send ends. One that failed once the head of the response had arrived still brings what
 * there is of it, marked `incomplete`, beside the error.
 */
export type SendResult = Ok<HttpResponse> | (Err & { response?: HttpResponse | undefined });

export type RequestSendRequest = z.infer<typeof requestSendRequestSchema>;
