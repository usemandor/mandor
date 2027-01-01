import {
    CONNECTION_MAXIMA,
    type ConnectionDefaults,
    FACTORY_CONNECTION_DEFAULTS,
    handshakeOptionsSchema,
    keepaliveOptionsSchema,
    resolvedHandshake,
    resolvedKeepalive,
    resolvedRetry,
    resolvedSocketio,
    resolvedWebsocket,
    retryOptionsSchema,
    socketIoOptionsSchema,
    websocketOptionsSchema,
} from '@mandor/schema';
import { createStore } from 'zustand/vanilla';

/** Where the defaults of the connections live: this app's own, beside its preferences. */
export const CONNECTION_DEFAULTS_STORAGE_KEY = 'mandor.async.connectionDefaults';

type ConnectionDefaultsState = {
    defaults: ConnectionDefaults;
};

type ConnectionDefaultsActions = {
    setDefaults: (defaults: ConnectionDefaults) => void;
};

type Parser<Value> = { safeParse: (value: unknown) => { data?: Value; success: boolean } };

function groupOf<Value>(schema: Parser<Value>, value: unknown): Value | undefined {
    const parsed = schema.safeParse(value);

    return parsed.success ? parsed.data : undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** A group as kept, with each number past its ceiling read as the ceiling. */
function within(group: unknown, maxima: Readonly<Partial<Record<string, number>>>): unknown {
    if (!isRecord(group)) {
        return group;
    }

    return Object.fromEntries(
        Object.entries(group).map(([key, value]) => [
            key,
            typeof value === 'number' ? Math.min(value, maxima[key] ?? value) : value,
        ]),
    );
}

/** A first wait above the longest one raises it: the two were kept crossed. */
function uncrossed(retry: unknown): unknown {
    if (!isRecord(retry)) {
        return retry;
    }

    const { initialWaitMs, maximumWaitMs } = retry;

    if (typeof initialWaitMs !== 'number' || typeof maximumWaitMs !== 'number') {
        return retry;
    }

    return { ...retry, maximumWaitMs: Math.max(initialWaitMs, maximumWaitMs) };
}

/** Each group as it was kept, moved inside what the domain takes. */
function keptGroups(stored: Record<string, unknown>): Record<keyof ConnectionDefaults, unknown> {
    return {
        handshake: within(stored['handshake'], CONNECTION_MAXIMA.handshake),
        keepalive: within(stored['keepalive'], CONNECTION_MAXIMA.keepalive),
        retry: uncrossed(within(stored['retry'], CONNECTION_MAXIMA.retry)),
        socketio: within(stored['socketio'], CONNECTION_MAXIMA.socketio),
        websocket: within(stored['websocket'], CONNECTION_MAXIMA.websocket),
    };
}

/**
 * What was kept, group by group, read as a connection that saved those groups: each group the
 * domain no longer reads falls back to the factory alone, and a setting a later version adds
 * takes its factory value.
 */
function defaultsOf(value: unknown): ConnectionDefaults {
    const stored = keptGroups(isRecord(value) ? value : {});
    const saved = {
        handshake: groupOf(handshakeOptionsSchema, stored.handshake),
        keepalive: groupOf(keepaliveOptionsSchema, stored.keepalive),
        retry: groupOf(retryOptionsSchema, stored.retry),
        socketio: groupOf(socketIoOptionsSchema, stored.socketio),
        websocket: groupOf(websocketOptionsSchema, stored.websocket),
    };
    const { maximumMessageSizeKiB, verifyCertificate } = resolvedWebsocket(saved);
    const socketio = resolvedSocketio(saved);

    return {
        handshake: resolvedHandshake(saved),
        keepalive: resolvedKeepalive(saved),
        retry: resolvedRetry(saved),
        socketio: {
            ackTimeoutMs: socketio.ackTimeoutMs,
            maximumMessageSizeKiB: socketio.maximumMessageSizeKiB,
            verifyCertificate: socketio.verifyCertificate,
        },
        websocket: { maximumMessageSizeKiB, verifyCertificate },
    };
}

/** The defaults of the connections as the app kept them, or the factory ones. */
export function readConnectionDefaults(): ConnectionDefaults {
    try {
        const stored = window.localStorage.getItem(CONNECTION_DEFAULTS_STORAGE_KEY);

        return defaultsOf(stored === null ? {} : (JSON.parse(stored) as unknown));
    } catch {
        return FACTORY_CONNECTION_DEFAULTS;
    }
}

function writeConnectionDefaults(defaults: ConnectionDefaults): void {
    try {
        window.localStorage.setItem(CONNECTION_DEFAULTS_STORAGE_KEY, JSON.stringify(defaults));
    } catch {
        // A storage that refuses keeps the defaults for this run: the next open still uses them.
    }
}

// store-scope: window — the defaults are the app's: every origin and workspace dials with them.
export const connectionDefaultsStore = createStore<
    ConnectionDefaultsActions & ConnectionDefaultsState
>()((set) => ({
    defaults: readConnectionDefaults(),
    setDefaults: (defaults) => {
        writeConnectionDefaults(defaults);
        set({ defaults });
    },
}));
