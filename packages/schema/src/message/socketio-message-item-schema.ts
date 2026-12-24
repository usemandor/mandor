import { z } from 'zod';

import { MESSAGE_FIELDS_SHAPE } from './message-fields.js';
import type { SocketIoMessageItem } from './socketio-message-item.js';

/** The Socket.IO message as one flat record, envelope name included. */
export const socketIoMessageItemSchema = z.object({
    ...MESSAGE_FIELDS_SHAPE,
    event: z.string().regex(/\S/).optional(),
    expectAck: z
        .object({
            enabled: z.boolean(),
            timeoutMs: z.number().int().positive().max(3_600_000),
        })
        .optional(),
}) satisfies z.ZodType<SocketIoMessageItem>;
