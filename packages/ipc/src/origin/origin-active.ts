import { slugSchema } from '@mandor/schema';
import { z } from 'zod';

import { resultSchema } from '../result/result-schema.js';

/** Which origin main works in, or nothing while none is open: a window starts in that one. */
export type ActiveOrigin = { id: string | null };

const activeOriginSchema = z.object({ id: slugSchema.nullable() }).strict();

export const originActiveResultSchema = resultSchema(activeOriginSchema);
