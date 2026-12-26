import { z } from 'zod';

/**
 * How long a script may work and how big a body it receives, as the person chose them in the
 * settings, which live in the window: it hands them to main when it is up and at each change.
 * Neither goes over the largest the settings offer.
 */
export const scriptsConfigureRequestSchema = z
    .object({
        maxSeconds: z.number().int().positive().max(60),
        maxBodyMb: z.number().int().positive().max(25),
    })
    .strict();

export type ScriptsConfigureRequest = z.infer<typeof scriptsConfigureRequestSchema>;
