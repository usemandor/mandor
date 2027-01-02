import { collectionPathSchema, entityNameSchema, slugSchema } from '@mandor/schema';
import { z } from 'zod';

/** What says where a message of a call comes from: main reads the values its templates name. */
const messagePlaceShape = {
    workspaceId: slugSchema,
    /** The collection item the message was loaded from, so the timeline can name it. */
    origin: entityNameSchema.nullable(),
    /** The folders of that item resolve its variables; null for a message nobody saved. */
    itemPath: collectionPathSchema.nullable(),
};

/** The id is the window's and new on every call: the timeline groups its frames under it. */
const callShape = { connectionId: slugSchema, callId: z.uuid() };

/**
 * Starts a call of a method on an open gRPC connection. The message travels as the template the
 * person wrote; a method that takes several may start with none.
 */
export const wsCallStartRequestSchema = z
    .object({
        ...callShape,
        ...messagePlaceShape,
        /** `package.Service/Method`. */
        method: z.string().min(1),
        message: z.string().optional(),
        /** The definition of the workspace the method is in; absent, the server describes it. */
        definition: slugSchema.optional(),
    })
    .strict();

export const wsCallSendRequestSchema = z
    .object({ ...callShape, ...messagePlaceShape, message: z.string() })
    .strict();

/** Names a live call, to finish sending on it or to cancel it. */
export const wsCallRequestSchema = z.object(callShape).strict();

/**
 * Asks for the contract the methods of a connection are picked from: a definition of the
 * workspace, or what the server of the open connection describes.
 */
export const wsGrpcContractRequestSchema = z
    .object({
        connectionId: slugSchema,
        workspaceId: slugSchema,
        definition: slugSchema.optional(),
    })
    .strict();

export type WsCallStartRequest = z.infer<typeof wsCallStartRequestSchema>;
export type WsCallSendRequest = z.infer<typeof wsCallSendRequestSchema>;
export type WsCallRequest = z.infer<typeof wsCallRequestSchema>;
export type WsGrpcContractRequest = z.infer<typeof wsGrpcContractRequestSchema>;
