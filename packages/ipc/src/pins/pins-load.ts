import { slugSchema } from '@mandor/schema';
import { z } from 'zod';

import { resultSchema } from '../result/result-schema.js';
import { pinsSchema } from './pins-schema.js';

export const pinsLoadRequestSchema = z.object({ workspaceId: slugSchema }).strict();
export const pinsLoadResultSchema = resultSchema(pinsSchema);

export type PinsLoadRequest = z.infer<typeof pinsLoadRequestSchema>;
