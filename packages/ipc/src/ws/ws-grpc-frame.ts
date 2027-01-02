import { z } from 'zod';

/** What a gRPC connection puts on the timeline about one call, as the transport names it. */
const GRPC_FRAME_KINDS = [
    'start',
    'waiting',
    'metadata',
    'message',
    'half-close',
    'unreadable',
    'end',
    'lost',
] as const;

export const wsGrpcFrameSchema = z.object({
    frame: z.enum(GRPC_FRAME_KINDS),
    callId: z.string().min(1),
    /** `package.Service/Method`. */
    method: z.string().min(1),
    /** How the call ended: on the `end` frame alone. */
    status: z
        .object({
            code: z.number().int().nonnegative(),
            name: z.string(),
            message: z.string(),
            source: z.enum(['server', 'client']),
        })
        .optional(),
});

export type WsGrpcFrame = z.infer<typeof wsGrpcFrameSchema>;
export type WsGrpcFrameKind = WsGrpcFrame['frame'];
