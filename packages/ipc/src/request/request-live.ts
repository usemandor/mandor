import { httpResponseSchema } from '@mandor/schema';
import { z } from 'zod';

/** The most events of a live answer the window keeps; the oldest go first. */
export const LIVE_EVENTS_KEPT = 5_000;

/** The most those events may weigh together, in bytes of the window's strings. */
export const LIVE_BYTES_KEPT = 8 * 1024 * 1024;

/** The most one event may weigh and still be listed. */
export const LIVE_EVENT_BYTES = 1024 * 1024;

const countSchema = z.number().int().nonnegative();

const liveEventSchema = z
    .object({
        /** When it arrived, in milliseconds of the epoch. */
        at: countSchema,
        data: z.string(),
        event: z.string().optional(),
        eventId: z.string().optional(),
    })
    .strict();

/**
 * Pushed to the window while an answer of events arrives: its head once, with nothing of its body
 * yet, then the events in batches. Every text in it is already redacted in main.
 */
export const requestLiveSchema = z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('head'), sendId: z.uuid(), response: httpResponseSchema }).strict(),
    z
        .object({
            kind: z.literal('events'),
            sendId: z.uuid(),
            events: z.array(liveEventSchema).max(LIVE_EVENTS_KEPT),
            /** What the body has brought so far, as it came over the wire. */
            transferredBytes: countSchema,
            /** Events left behind since the last batch, and those too big to list. */
            dropped: countSchema,
            oversized: countSchema,
        })
        .strict(),
]);

export type RequestLive = z.infer<typeof requestLiveSchema>;

export type LiveEvent = z.infer<typeof liveEventSchema>;
