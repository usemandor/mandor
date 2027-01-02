import {
    BINARY_ENCODINGS,
    collectionPathSchema,
    CONNECTION_MAXIMA,
    entityNameSchema,
    mqttMessageItemSchema,
    mqttMessagePropertiesSchema,
    slugSchema,
    stompMessageItemSchema,
} from '@mandor/schema';
import { z } from 'zod';

/**
 * One frame on its way out, as a template. The renderer never resolves: it says where the
 * frame belongs and main reads the values, so a secret is only ever a string in main. The
 * environment is the one the socket opened with, which main holds: the window names none.
 *
 * `origin` is the collection item the frame came from, so the timeline can name it. A frame
 * written by hand in the composer comes from nothing and says so.
 */
export const wsSendRequestSchema = z
    .object({
        connectionId: slugSchema,
        workspaceId: slugSchema,
        template: z.string(),
        /**
         * The schema the payload promises to meet, when it carries one. Main is who
         * checks it, over the frame it resolved: the mark of the timeline is its answer.
         * No ceiling: the file of the message has none either.
         */
        schema: z.string().optional(),
        origin: entityNameSchema.nullable(),
        /**
         * The collection item the frame was loaded from, whose folders resolve its variables;
         * null for free text. Main reads the chain itself and never trusts values from here.
         */
        itemPath: collectionPathSchema.nullable(),
        /** The event of an emission, or the topic of a publish, which may be long. */
        event: z.string().min(1).max(65_535).optional(),
        /**
         * The topic travels as written: it is one a broker named, and filling a variable into
         * what came from outside would send a value to wherever its sender chose.
         */
        literalEvent: z.boolean().optional(),
        /**
         * The payload was written as JSON. The wire carries text, and a transport that sends
         * typed arguments (Socket.IO) needs to be told that this text spells a value, not a
         * string; main reads it only after the variables are in.
         */
        asJson: z.boolean().optional(),
        /**
         * The frame leaves as bytes, read this way from the resolved text. Absent, it leaves as
         * the text it is.
         */
        binary: z.enum(BINARY_ENCODINGS).optional(),
        expectAck: z
            .object({
                timeoutMs: z.number().int().positive().max(CONNECTION_MAXIMA.socketio.ackTimeoutMs),
            })
            .strict()
            .optional(),
        /** How a broker is to deliver it. The other transports take none of it. */
        delivery: z
            .object({
                qos: mqttMessageItemSchema.shape.qos,
                retain: mqttMessageItemSchema.shape.retain,
                properties: mqttMessagePropertiesSchema.optional(),
                /** What a STOMP frame carries beside its destination. */
                headers: stompMessageItemSchema.shape.headers,
                /** Whether a STOMP server is asked to answer that it took the message. */
                receipt: z.boolean().optional(),
            })
            .strict()
            .optional(),
    })
    .strict();

export type WsSendRequest = z.infer<typeof wsSendRequestSchema>;
