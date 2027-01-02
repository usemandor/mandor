import { z } from 'zod';

import { requestLineSchema } from '../request/request-item-schema.js';
import type { RequestLine } from '../request/request-line.js';
import { CONNECTION_MAXIMA } from './connection-maxima.js';
import { maximumMessageSizeKiBSchema } from './websocket-options.js';

/** The protocol versions to ask a broker for; `negotiate` offers all and takes its pick. */
export const STOMP_VERSION_CHOICES = ['negotiate', '1.2', '1.1', '1.0'] as const;

export type StompVersionChoice = (typeof STOMP_VERSION_CHOICES)[number];

/**
 * The settings a STOMP connection carries beside its url. Every field stands alone: a file may
 * name one and not the others, and what is absent is the default.
 */
export type StompOptions = {
    version?: StompVersionChoice | undefined;
    /** The virtual host asked for; empty leaves it to the broker. */
    host?: string | undefined;
    /** Headers of the person's own in the CONNECT; one named as ours takes its place. */
    connectHeaders?: RequestLine[] | undefined;
    /** Milliseconds between the beats this client offers to send; 0 offers none. */
    heartbeatOutMs?: number | undefined;
    /** Milliseconds between the beats asked of the broker; 0 asks none. */
    heartbeatInMs?: number | undefined;
    /** Largest frame accepted, in KiB; a bigger one closes the connection. */
    maximumMessageSizeKiB?: number | undefined;
    /** Whether a secure line validates the server certificate. */
    verifyCertificate?: boolean | undefined;
};

const beat = z.number().int().nonnegative();

export const stompOptionsSchema = z.object({
    version: z.enum(STOMP_VERSION_CHOICES).optional(),
    host: z.string().max(65_535).optional(),
    connectHeaders: z.array(requestLineSchema).optional(),
    heartbeatOutMs: beat.max(CONNECTION_MAXIMA.stomp.heartbeatOutMs).optional(),
    heartbeatInMs: beat.max(CONNECTION_MAXIMA.stomp.heartbeatInMs).optional(),
    maximumMessageSizeKiB: maximumMessageSizeKiBSchema.optional(),
    verifyCertificate: z.boolean().optional(),
}) satisfies z.ZodType<StompOptions>;

/** What a connection without options of its own dials with; its limits are the websocket's. */
export const DEFAULT_STOMP_OPTIONS = {
    version: 'negotiate',
    host: '',
    heartbeatOutMs: 10_000,
    heartbeatInMs: 10_000,
} satisfies StompOptions;
