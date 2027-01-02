import { type ConnectionDefaults, FACTORY_CONNECTION_DEFAULTS } from './connection-settings.js';
import type { Connection } from './connection.js';
import { fieldsOver } from './fields-over.js';
import type { GrpcOptions } from './grpc-options.js';

/** The gRPC settings with every default filled; what is not set stays absent. */
export type ResolvedGrpc = {
    includeDefaults: boolean;
    maximumMessageSizeKiB: number;
    verifyCertificate: boolean;
} & Pick<GrpcOptions, 'authority' | 'deadlineMs' | 'definition' | 'keepaliveMs'>;

/** The settings that always say something. */
type Filled = Pick<ResolvedGrpc, 'includeDefaults' | 'maximumMessageSizeKiB' | 'verifyCertificate'>;

/** The gRPC settings this connection dials with; its limits default to the websocket's. */
export function resolvedGrpc(
    connection: Pick<Connection, 'grpc'>,
    defaults: ConnectionDefaults = FACTORY_CONNECTION_DEFAULTS,
): ResolvedGrpc {
    const { authority, deadlineMs, definition, keepaliveMs, ...saved } = connection.grpc ?? {};

    return {
        ...fieldsOver<Filled>(saved, {
            includeDefaults: true,
            maximumMessageSizeKiB: defaults.websocket.maximumMessageSizeKiB,
            verifyCertificate: defaults.websocket.verifyCertificate,
        }),
        // An authority nobody wrote is the host of the url, which the engine takes by itself.
        ...(authority === undefined || authority === '' ? {} : { authority }),
        ...(deadlineMs === undefined ? {} : { deadlineMs }),
        ...(definition === undefined ? {} : { definition }),
        ...(keepaliveMs === undefined ? {} : { keepaliveMs }),
    };
}
