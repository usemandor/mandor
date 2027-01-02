import { entityNameSchema, slugSchema } from '@mandor/schema';
import { z } from 'zod';

import { brokerFieldsShape, type BrokerFields } from './ws-broker-fields.js';
import { wsGrpcFrameSchema, type WsGrpcFrame } from './ws-grpc-frame.js';
import { wsSubscriptionStateSchema, type WsSubscriptionState } from './ws-subscription.js';

/** The frames a GraphQL socket carries, named as the timeline names them, whichever protocol. */
const GRAPHQL_FRAME_KINDS = [
    'init',
    'ack',
    'connection-error',
    'ping',
    'pong',
    'keepalive',
    'start',
    'next',
    'error',
    'complete',
    'stop',
    'terminate',
    'lost',
    'interrupted',
] as const;

type GraphqlFrameKind = (typeof GRAPHQL_FRAME_KINDS)[number];

/** One frame seen on the socket, inbound or outbound. */
export type ActivityRecord = BrokerFields & {
    direction: 'in' | 'out';
    /** The text of the frame, or the base64 of its bytes when `binary` says so. */
    data: string;
    /**
     * Whether `data` carries bytes instead of text. A frame that is not UTF-8 would be
     * destroyed by the conversion, so it travels encoded and the window decodes it once.
     */
    binary?: boolean | undefined;
    /** Epoch milliseconds, for the timeline. */
    at: number;
    /**
     * The collection item this frame was sent from, when it was sent from one. A frame written
     * by hand in the composer, and every frame that arrives, came from no item and carries
     * nothing here.
     */
    origin?: string | undefined;
    /** The named event that carried the frame; the transports without names say nothing. */
    event?: string | undefined;
    /** The identifier of this emission, when it asked to hear back about it. */
    id?: string | undefined;
    /** The identifier of the emission this frame answers. */
    replyTo?: string | undefined;
    /** The id the server gave a server-sent event. */
    eventId?: string | undefined;
    /** Whether this frame is the close of a wait that ran out of time. */
    timedOut?: boolean | undefined;
    /** Whether the frame left without meeting the schema its item promised. */
    schemaUnmet?: boolean | undefined;
    /** Whether nothing could check the frame that left against its schema. */
    schemaUnchecked?: boolean | undefined;
    /** How long the answer took, measured from the emission it answers. */
    elapsedMs?: number | undefined;
    /**
     * How many arguments the event carried, when it was not exactly one: none, or several. A
     * frame with one says nothing here, and neither does a transport without events.
     */
    args?: number | undefined;
    /** The one argument was a string that also reads as a number, a boolean or a null. */
    asString?: boolean | undefined;
    /** Whether this answer came after the wait for it had run out. */
    lateReply?: boolean | undefined;
    /** Whether this closes a wait whose connection dropped: nobody knows what the server did. */
    lost?: boolean | undefined;
    /** The number of a frame this side sent: what is learned of it later comes under it. */
    sendId?: number | undefined;
    /** Whether the frame of that number never left: its line went first. */
    unsent?: boolean | undefined;
    /**
     * What a GraphQL socket made of the frame: its kind, and the operation it belongs to. The
     * frames of the socket itself — the greeting, a ping — belong to none.
     */
    graphql?: { message: GraphqlFrameKind; operationId?: string | undefined } | undefined;
    /** What a gRPC connection says of one of its calls. */
    grpc?: WsGrpcFrame | undefined;
};

const activityRecordSchema = z.object({
    direction: z.enum(['in', 'out']),
    data: z.string(),
    binary: z.boolean().optional(),
    at: z.number().int().nonnegative(),
    origin: entityNameSchema.optional(),
    // What the server names an event is its own: nothing at all is a name too.
    event: z.string().optional(),
    id: z.string().min(1).optional(),
    replyTo: z.string().min(1).optional(),
    eventId: z.string().optional(),
    timedOut: z.boolean().optional(),
    schemaUnmet: z.boolean().optional(),
    schemaUnchecked: z.boolean().optional(),
    elapsedMs: z.number().int().nonnegative().optional(),
    args: z.number().int().nonnegative().optional(),
    asString: z.boolean().optional(),
    lateReply: z.boolean().optional(),
    lost: z.boolean().optional(),
    sendId: z.number().int().positive().optional(),
    unsent: z.boolean().optional(),
    ...brokerFieldsShape,
    graphql: z
        .object({
            message: z.enum(GRAPHQL_FRAME_KINDS),
            operationId: z.string().min(1).optional(),
        })
        .optional(),
    grpc: wsGrpcFrameSchema.optional(),
}) satisfies z.ZodType<ActivityRecord>;

/**
 * What the window keeps of the activity of one connection: at most this many entries, the largest
 * count the settings offer, and this many bytes until the settings say another weight. Main reads
 * them too, so a batch past them crosses with only its tail: the front would be dropped on
 * arrival.
 */
export const ACTIVITY_WINDOW_ENTRIES = 2000;
export const ACTIVITY_WINDOW_BYTES = 2 * 1024 * 1024;

/** Activity travels in batches: a busy socket must not become one IPC per frame. */
export type WsActivityPush = {
    connectionId: string;
    /**
     * How many frames of the front of the batch main left behind: past the caps of the window,
     * they would have been dropped on arrival. The window counts them with the ones it drops.
     */
    dropped?: number | undefined;
    /**
     * The operations whose end was among the frames main left behind: the window no longer shows
     * those frames, and still takes each of these operations off the list of the live ones.
     */
    ended?: string[] | undefined;
    /** The concrete environment used when this socket was opened. */
    environmentId: string | null;
    records: ActivityRecord[];
    /**
     * What a broker made of the subscriptions of the batch, said apart: the window knows each even
     * when main left its frame behind.
     */
    subscriptions?: WsSubscriptionState[] | undefined;
};

export const wsActivityPushSchema = z.object({
    connectionId: slugSchema,
    dropped: z.number().int().positive().optional(),
    ended: z.array(z.string().min(1)).optional(),
    environmentId: slugSchema.nullable(),
    records: z.array(activityRecordSchema),
    subscriptions: z.array(wsSubscriptionStateSchema).optional(),
}) satisfies z.ZodType<WsActivityPush>;
