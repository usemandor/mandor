import { slugSchema } from '@mandor/schema';
import { z } from 'zod';

import { wsFailureReasonSchema, type WsFailureReason } from './ws-failure-reason.js';

/** The life of a socket in main, in the terms the tab needs to paint its state dot. */
export type WsState =
    'idle' | 'connecting' | 'open' | 'closing' | 'closed' | 'error' | 'reconnecting';

const wsStateSchema = z.enum([
    'idle',
    'connecting',
    'open',
    'closing',
    'closed',
    'error',
    'reconnecting',
]) satisfies z.ZodType<WsState>;

/** How a socket ended, as the server or the client said it: the close code and its words. */
type WsClosure = { code: number; reason: string };

const wsClosureSchema = z.object({
    code: z.number().int(),
    reason: z.string(),
}) satisfies z.ZodType<WsClosure>;

/** Main pushes one of these every time a socket changes state; `attempt` marks a retry push. */
export type WsStatePush = {
    /** What the server answered to the attempt `reason` speaks of, when it said anything. */
    answer?: string | undefined;
    attempt?: number | undefined;
    /** The server was who disconnected the socket, which is not dialled again. */
    byServer?: boolean | undefined;
    /** How the socket the retry push follows ended: its close code and the reason it came with. */
    closure?: WsClosure | undefined;
    connectionId: string;
    /**
     * The tries ran out on a socket that had been open, and the server did not end them with a
     * close that no retry mends. The window reads it to open the connection again once the
     * network is back.
     */
    exhausted?: boolean | undefined;
    /** Why the attempt a retry push follows could not open. Absent: a live socket dropped. */
    reason?: WsFailureReason | undefined;
    /** The id an open event stream asked to go on from: said only when the request sent it. */
    resumedAfter?: string | undefined;
    state: WsState;
    /** How long a retry waits, said only when the server asked to be waited. */
    waitMs?: number | undefined;
};

export const wsStatePushSchema = z.object({
    answer: z.string().optional(),
    attempt: z.number().optional(),
    byServer: z.boolean().optional(),
    closure: wsClosureSchema.optional(),
    connectionId: slugSchema,
    exhausted: z.boolean().optional(),
    reason: wsFailureReasonSchema.optional(),
    resumedAfter: z.string().optional(),
    state: wsStateSchema,
    waitMs: z.number().int().nonnegative().optional(),
}) satisfies z.ZodType<WsStatePush>;
