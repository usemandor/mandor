import type { WsOpenRequest } from '@mandor/ipc';
import { isSentQueryRow, queryValueOf } from '@mandor/schema';
import { trimHeaderValue, urlWithQuery, type AuthParts, type QueryPairs } from '@mandor/vars';

import type { ConnectionTemplate } from './connection-effects.js';
import type { SocketOpenRequest } from './socket-requests.js';

/**
 * The Socket.IO dial flattened for the port; the open of a websocket carries none of it. The
 * values of its auth go as `templatesOf` had them resolved.
 */
export function socketioFieldsOf(
    socketio: WsOpenRequest['socketio'],
    values: Record<string, string>,
): Partial<SocketOpenRequest> {
    if (socketio === undefined) {
        return {};
    }

    return {
        ...(socketio.namespace === undefined ? {} : { namespace: socketio.namespace }),
        ...(socketio.enginePath === undefined ? {} : { enginePath: socketio.enginePath }),
        ...(socketio.engineTransport === undefined
            ? {}
            : { engineTransport: socketio.engineTransport }),
        ...(socketio.auth === undefined ? {} : { auth: resolvedAuth(socketio.auth, values) }),
        ...(socketio.version === undefined ? {} : { socketioVersion: socketio.version }),
    };
}

/** The names of the auth are the server's: only what each one holds is resolved. */
function resolvedAuth(
    auth: Record<string, string>,
    values: Record<string, string>,
): Record<string, string> {
    return Object.fromEntries(
        Object.entries(auth).map(([name, written]) => [name, values[`auth:${name}`] ?? written]),
    );
}

/** The fields of the open that pass through as the renderer resolved them, when it sent them. */
export function definedOf<Key extends keyof WsOpenRequest>(
    input: WsOpenRequest,
    keys: readonly Key[],
): Partial<Pick<WsOpenRequest, Key>> {
    const defined: Partial<Pick<WsOpenRequest, Key>> = {};

    for (const key of keys) {
        const value = input[key];

        if (value !== undefined) {
            defined[key] = value;
        }
    }

    return defined;
}

/** The auth of the handshake dials first: the subprotocols of the connection follow it. */
export function subprotocolsField(
    input: WsOpenRequest,
    parts: AuthParts,
): Partial<SocketOpenRequest> {
    const subprotocols = [...parts.subprotocols, ...(input.subprotocols ?? [])];

    return subprotocols.length === 0 ? {} : { subprotocols };
}

/** The header the template wrote wins over the one the auth would add, whatever the case. */
export function headersWithAuth(
    written: Record<string, string>,
    auth: readonly [string, string][],
): Record<string, string> {
    const writtenNames = new Set(Object.keys(written).map((name) => name.toLowerCase()));

    return Object.fromEntries([
        ...auth.filter(([name]) => !writtenNames.has(name.toLowerCase())),
        ...Object.entries(written),
    ]);
}

// jscpd:ignore-start — the renderer shows the url the main process dials and the two cannot
// import each other: each reads the same table of params on its own side.
/** The params the table says ride first; the query the auth produces rides after them. */
export function handshakeParams(
    values: Record<string, string>,
    template: ConnectionTemplate,
): [string, string | null][] {
    const pairs: [string, string | null][] = [];

    for (const [index, line] of (template.params ?? []).entries()) {
        if (!isSentQueryRow(line)) {
            continue;
        }

        const at = String(index);

        pairs.push([
            values[`param:${at}:key`] ?? line.key,
            queryValueOf(line, values[`param:${at}:value`] ?? line.value),
        ]);
    }

    return pairs;
}
// jscpd:ignore-end

/** The params of the handshake and the query of the auth, on the resolved url. */
export function urlWithAuthQuery(base: string, query: QueryPairs): string {
    const { written, literal = [] } = query;

    if (written.length === 0 && literal.length === 0) {
        return base;
    }

    return urlWithQuery(base, query);
}

/**
 * Every template of the handshake by key: `url`, `headerName:<name>` and `header:<name>`, by the
 * name as written, `param:<i>:key|value` and `auth:<name>`, the auth a Socket.IO sends.
 */
export function templatesOf(
    template: ConnectionTemplate,
    auth: Record<string, string> = {},
): Record<string, string> {
    const headers = Object.entries(template.headers ?? {}).flatMap(
        ([name, value]): [string, string][] => [
            [`headerName:${name}`, name],
            [`header:${name}`, value],
        ],
    );
    const params = (template.params ?? []).flatMap((line, index): [string, string][] => {
        const at = String(index);

        return [
            [`param:${at}:key`, line.key],
            [`param:${at}:value`, line.value],
        ];
    });

    const sent = Object.entries(auth).map(([name, value]): [string, string] => [
        `auth:${name}`,
        value,
    ]);

    return Object.fromEntries<string>([['url', template.url], ...headers, ...params, ...sent]);
}

/** The headers by their resolved name; two names that resolve alike leave the last one. */
export function handshakeHeaders(values: Record<string, string>): Record<string, string> {
    return Object.fromEntries(
        Object.entries(values)
            .filter(([key]) => key.startsWith('header:'))
            .map(([key, value]) => {
                const written = key.slice('header:'.length);

                return [values[`headerName:${written}`] ?? written, trimHeaderValue(value)];
            }),
    );
}
