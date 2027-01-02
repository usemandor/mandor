import { z } from 'zod';

import { requestLineSchema } from '../request/request-item-schema.js';
import { MESSAGE_FIELDS_SHAPE } from './message-fields.js';
import type { StompMessageItem } from './stomp-message-item.js';

/** The STOMP message as one flat record, envelope name included. */
export const stompMessageItemSchema = z.object({
    ...MESSAGE_FIELDS_SHAPE,
    destination: z.string().regex(/\S/).optional(),
    receipt: z.boolean().optional(),
    headers: z.array(requestLineSchema).optional(),
}) satisfies z.ZodType<StompMessageItem>;
