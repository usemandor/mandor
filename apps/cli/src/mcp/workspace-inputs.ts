import { z } from 'zod';

import { AUTH } from './auth-input.js';
import { toolArguments } from './input-schema.js';
/** How a tool names the workspace it works on. */
export const WORKSPACE = z.string().describe('The workspace, by its name or its id.');

/** How a tool names an origin: by the name the app shows, and which app it is of. */
export const ORIGIN_OF_APP = {
    origin: z.string().describe('The origin, by the name the app shows: "Local" is always there.'),
    app: z
        .enum(['request', 'realtime'])
        .describe(
            'request: HTTP, GraphQL and gRPC. realtime: WebSocket, Socket.IO, Server-Sent Events, MQTT, STOMP and gRPC.',
        ),
};

export const CREATE_INPUT = toolArguments({
    ...ORIGIN_OF_APP,
    name: z.string(),
});

export const UPDATE_INPUT = toolArguments({
    workspace: WORKSPACE,
    expectedHash: z.string().describe('The hash list_workspaces or the last write answered.'),
    name: z.string().optional(),
    auth: AUTH.nullable()
        .optional()
        .describe('Everything in the workspace inherits it. null takes it away.'),
    defaultEnvironment: z
        .string()
        .nullable()
        .optional()
        .describe('The environment it opens on, by name or id. null for none.'),
});

export const DELETE_INPUT = toolArguments({
    workspace: WORKSPACE,
    confirmName: z.string().describe('The exact name of the workspace, written again.'),
});
