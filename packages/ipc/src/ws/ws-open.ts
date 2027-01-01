import {
    authConfigSchema,
    CONNECTION_MAXIMA,
    connectionScriptsSchema,
    connectionTransportSchema,
    connectionUrlSchema,
    graphqlOptionsSchema,
    grpcOptionsSchema,
    mqttOptionsSchema,
    socketIoOptionsSchema,
    slugSchema,
    stompOptionsSchema,
    subscriptionEntrySchema,
    urlMatchesTransport,
} from '@mandor/schema';
import { z } from 'zod';

const MAXIMUM_MESSAGE_BYTES = CONNECTION_MAXIMA.websocket.maximumMessageSizeKiB * 1024;

// The url travels as the template the file stores, `{{vars}}` included: what it resolves to is
// checked once the environment has filled it in, right before the socket dials. The scheme the
// template speaks is checked here as a pair with the transport — a websocket dials ws(s),
// Socket.IO dials http(s), gRPC dials grpc(s) — because the renderer is the part of Mandor a stranger can reach.
// The graphql group travels as the person wrote it: its `connectionParams` is a template main
// resolves against the environment, like the url. The rest of what the connection dials with — the
// socketio group, subprotocols, frame ceiling,
// certificate, handshake wait, retry, keepalive — is configuration, not data, so it travels resolved and is
// only checked here.
export const wsOpenRequestSchema = z
    .object({
        connectionId: slugSchema,
        workspaceId: slugSchema,
        environmentId: slugSchema.nullable(),
        transport: connectionTransportSchema,
        template: z.object({
            url: connectionUrlSchema,
            headers: z.record(z.string(), z.string()).optional(),
            params: z
                .array(
                    z.object({
                        key: z.string(),
                        value: z.string(),
                        enabled: z.boolean(),
                        bare: z.boolean().optional(),
                    }),
                )
                .optional(),
            auth: authConfigSchema.optional(),
        }),
        socketio: socketIoOptionsSchema.optional(),
        graphql: graphqlOptionsSchema.optional(),
        grpc: grpcOptionsSchema.optional(),
        // Like the graphql group: what of it is a template main resolves. The subscriptions that
        // are on are asked for as soon as the broker takes the connection.
        mqtt: mqttOptionsSchema.optional(),
        stomp: stompOptionsSchema.optional(),
        subscriptions: z.array(subscriptionEntrySchema).optional(),
        // The scripts of the connection as the tab holds them: main runs `onBeforeConnect` before
        // it dials, and keeps them for the life of the socket. Whether each may run is main's call.
        scripts: connectionScriptsSchema.optional(),
        // The person asked to connect without running them: what scripts set before still counts.
        skipScripts: z.boolean().optional(),
        subprotocols: z.array(z.string().min(1)).max(8).optional(),
        maximumMessageSizeBytes: z.number().int().positive().max(MAXIMUM_MESSAGE_BYTES).optional(),
        verifyCertificate: z.boolean().optional(),
        encodeUrl: z.boolean().optional(),
        handshakeTimeoutMs: z
            .number()
            .int()
            .min(1)
            .max(CONNECTION_MAXIMA.handshake.timeoutMs)
            .optional(),
        reconnect: z
            .object({
                baseMs: z.number().int().min(0),
                ceilingMs: z.number().int().min(0),
                maxAttempts: z.number().int().min(0).max(CONNECTION_MAXIMA.retry.attempts),
                spread: z.number().min(0).max(1).optional(),
            })
            .strict()
            .optional(),
        keepalive: z
            .object({
                intervalMs: z.number().int().min(1),
                pongTimeoutMs: z.number().int().min(1),
            })
            .strict()
            .optional(),
    })
    .strict()
    .superRefine((request, context) => {
        if (!urlMatchesTransport(request.transport, request.template.url)) {
            context.addIssue({ code: 'custom', message: 'url', path: ['template', 'url'] });
        }

        const auth = request.template.auth;

        if (
            auth !== undefined &&
            'type' in auth &&
            auth.type === 'apikey' &&
            auth.in === 'cookie'
        ) {
            context.addIssue({
                code: 'custom',
                message: 'a cookie does not apply to the handshake',
                path: ['template', 'auth'],
            });
        }
    });

export type WsOpenRequest = z.infer<typeof wsOpenRequestSchema>;
