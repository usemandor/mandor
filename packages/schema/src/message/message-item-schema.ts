import { z } from 'zod';

import { MESSAGE_FIELDS_SHAPE } from './message-fields.js';
import type { MessageItem } from './message-item.js';

/**
 * The message as one flat record, envelope name included. A channel is optional but never
 * blank: absent says nobody named it, and whitespace says the field was left half typed.
 */
export const messageItemSchema = z.object({
    ...MESSAGE_FIELDS_SHAPE,
    channel: z.string().regex(/\S/).optional(),
}) satisfies z.ZodType<MessageItem>;
