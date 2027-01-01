import { z } from 'zod';

/** The app a tool is about, as every tool that asks for one says it. */
export const APP = z
    .enum(['request', 'realtime'])
    .describe(
        'request: HTTP, GraphQL and gRPC requests; realtime: WebSocket, Socket.IO, Server-Sent Events, MQTT, STOMP and gRPC.',
    );
