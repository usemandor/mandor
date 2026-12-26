import { z } from 'zod';

import { limitValueSchema } from '../limits/limit-value.js';

/**
 * How many mebibytes of activity the window keeps of a connection: main cuts a batch at the same
 * weight, so what the window would drop on arrival does not cross.
 */
export const wsActivityConfigureRequestSchema = z
    .object({ maxMb: limitValueSchema('activity.maxMb') })
    .strict();

export type WsActivityConfigureRequest = z.infer<typeof wsActivityConfigureRequestSchema>;
