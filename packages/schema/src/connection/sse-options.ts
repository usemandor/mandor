import { z } from 'zod';

import { maximumMessageSizeKiBSchema } from './websocket-options.js';

/**
 * The settings a connection of server-sent events carries beside its url. Every field stands
 * alone: a file may name one and not the others, and what is absent is the default.
 */
export type SseOptions = {
    /** Largest event accepted, in KiB; a bigger one closes the connection. */
    maximumMessageSizeKiB?: number | undefined;
    /** Whether https validates the server certificate. Off is a decision, never a default. */
    verifyCertificate?: boolean | undefined;
};

export const sseOptionsSchema = z.object({
    maximumMessageSizeKiB: maximumMessageSizeKiBSchema.optional(),
    verifyCertificate: z.boolean().optional(),
});
