import { z } from 'zod';

import { connectionFieldsSchema } from './connection-schema.js';

const { shape } = connectionFieldsSchema;

/**
 * The parts of a connection that a document can carry besides its name, transport and address:
 * the own format carries all of them, a foreign one the few it has a place for.
 */
const extrasSchema = z.object({
    headers: shape.headers.optional(),
    params: shape.params,
    description: shape.description,
    auth: shape.auth,
    websocket: shape.websocket,
    socketio: shape.socketio,
    graphql: shape.graphql,
    sse: shape.sse,
    mqtt: shape.mqtt,
    stomp: shape.stomp,
    grpc: shape.grpc,
    subscriptions: shape.subscriptions,
    retry: shape.retry,
    keepalive: shape.keepalive,
    handshake: shape.handshake,
    autoConnect: shape.autoConnect,
    scripts: shape.scripts,
});

export type ConnectionExtras = z.infer<typeof extrasSchema>;

/**
 * What a document says about a connection beyond its address: its headers, switched off or not,
 * its query, notes, auth, transport settings and scripts. A part that is not a valid
 * one is left out and the rest stays, so a document with one odd key still brings its connection.
 */
export function connectionExtrasOf(fields: Readonly<Record<string, unknown>>): ConnectionExtras {
    const parsed = extrasSchema.safeParse(fields);

    if (parsed.success) {
        return parsed.data;
    }

    const refused = new Set(parsed.error.issues.map((issue) => issue.path[0]));
    const readable = Object.entries(fields).filter(([key]) => !refused.has(key));

    return extrasSchema.parse(Object.fromEntries(readable));
}

/**
 * The environment a document says the connection resolves against, when it names one this version
 * can read: the own format keeps the ids of its environments, so the name still points at the
 * same one. A name that does not read is left out, like any other part.
 */
export function connectionEnvironmentOf(fields: Readonly<Record<string, unknown>>): {
    environmentId?: string | null;
} {
    const read = shape.environmentId.safeParse(fields['environmentId']);

    return read.success ? { environmentId: read.data } : {};
}
