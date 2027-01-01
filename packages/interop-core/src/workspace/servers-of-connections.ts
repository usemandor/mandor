import {
    type Connection,
    type ConnectionTransport,
    scanTemplate,
    type Variable,
} from '@mandor/schema';

import { firstNameThat } from '../import/named-apart.js';
import type { InteropServer } from '../ir/interop-document.js';
import { addressRows, type AddressValues, addressValuesOf } from './address-values.js';
import { besideExtrasOf, placementsOf, type ServerPlacement } from './connection-beside.js';
import { mqttServerOf } from './mqtt-server-binding.js';
import { namespacedAddress } from './namespaced-address.js';
import { stompServerOf } from './stomp-server-settings.js';
import { templatedUrlOf } from './templated-url.js';
import type { WorkspaceData } from './workspace-data.js';

const SCHEME = /^[a-z][a-z0-9+.-]*:\/\//iu;

/** A server of a connection, and what the channels it carries are told of that connection. */
export type ConnectionServer = {
    server: InteropServer;
    connection: Pick<Connection, 'transport' | 'headers' | 'params'>;
};

/**
 * The servers of the connections of the workspace, each named after its connection, and after its
 * environment too when a connection stands for several.
 */
export function connectionServersOf(
    workspace: WorkspaceData,
    securityOf: (connection: Connection) => string[] = () => [],
): ConnectionServer[] {
    const { connections, environments, connectionEnvironments = environments } = workspace;
    const taken = new Set(connections.map(({ name }) => name));

    return connections.flatMap((connection) => {
        const placements = placementsOf(
            connection,
            connectionEnvironments,
            workspace.defaultEnvironment,
        );

        return placements.map((placement) => {
            const server = placedServer(workspace, connection, placement, securityOf(connection));
            const name = placements.length === 1 ? connection.name : splitName(server, taken);

            return { server: { ...server, name }, connection };
        });
    });
}

/** The server with the values of its environment, over the globals, and what it came from. */
function placedServer(
    { globals }: WorkspaceData,
    connection: Connection,
    placement: ServerPlacement,
    security: string[],
): InteropServer {
    const variables = [...globals, ...(placement.environment?.variables ?? [])];
    const server = serverOfConnection(connection, variables, security);
    const beside = besideExtrasOf(connection, placement, variables);
    const environment = placement.environment?.name;

    return {
        ...server,
        name: environment === undefined ? server.name : `${server.name} (${environment})`,
        extras: { ...server.extras, ...beside },
    };
}

function splitName({ name }: InteropServer, taken: Set<string>): string {
    const free = firstNameThat(name, (each) => !taken.has(each));

    taken.add(free);

    return free;
}

/**
 * One connection, one server, its address told with the values its own environment gives it. The
 * transport answers for the protocol: Socket.IO dials http(s) and says `socket.io`, a websocket
 * dials the scheme its address carries.
 */
export function serverOfConnection(
    connection: Connection,
    variables: readonly Variable[],
    security: string[] = [],
): InteropServer {
    // The globals and then the environment, the last row of a name the one that is sent.
    const values = addressValuesOf({
        environments: [],
        environmentId: null,
        globals: variables,
        folders: [],
        collection: [],
    });
    const address = dialedAddressOf(connection, values);

    return {
        name: connection.name,
        ...descriptionOf(connection),
        ...templatedUrlOf(address, addressRows(address, values)),
        protocol: protocolOf(connection.transport, address),
        security,
        extras: {},
        ...SERVER_WORDS[connection.transport]?.(connection),
    };
}

/** What the client dials: with Socket.IO, the namespace rides the path of the address. */
function dialedAddressOf({ url, transport, socketio }: Connection, values: AddressValues): string {
    const address = addressOf(url, values);

    if (transport === 'socketio') {
        return namespacedAddress(address, socketio?.namespace);
    }

    return address;
}

/**
 * The address with its scheme in sight. One that opens with a variable (`{{baseUrl}}/ws`,
 * `{{scheme}}://a.test`) takes its scheme from the value, and a document says the protocol and
 * the host apart: with the variable left in place, the scheme would be read twice, or not at all.
 */
function addressOf(url: string, { aliasOf }: AddressValues): string {
    const [opening] = scanTemplate(url);

    if (opening?.kind !== 'variable') {
        return url;
    }

    const name = `{{${opening.name}}}`;
    const written = url.replace(name, () => aliasOf(name));

    return SCHEME.test(written) ? written : url;
}

function descriptionOf({ description = '' }: Connection): Pick<InteropServer, 'description'> {
    return description.trim() === '' ? {} : { description };
}

/** A broker speaks MQTT whatever carries it; only whether the line is secured tells them apart. */
function mqttProtocolOf(url: string): string {
    return /^(?:mqtts|wss):/u.test(url) ? 'secure-mqtt' : 'mqtt';
}

/** STOMP is spoken over TCP and over a WebSocket; only whether the line is secured is told apart. */
function stompProtocolOf(url: string): string {
    return /^(?:stomps|wss):/u.test(url) ? 'stomps' : 'stomp';
}

function webSocketProtocolOf(url: string): string {
    return url.startsWith('wss:') ? 'wss' : 'ws';
}

/** What a server says of its connection beside the protocol, for the transports that have more. */
const SERVER_WORDS: Partial<
    Record<ConnectionTransport, (connection: Connection) => Partial<InteropServer>>
> = {
    mqtt: mqttServerOf,
    stomp: stompServerOf,
};

/** The protocols said by the transport; any other says the scheme its address carries. */
const PROTOCOL_OF: Partial<Record<ConnectionTransport, (url: string) => string>> = {
    mqtt: mqttProtocolOf,
    socketio: () => 'socket.io',
    stomp: stompProtocolOf,
};

function protocolOf(transport: ConnectionTransport, url: string): string {
    return (PROTOCOL_OF[transport] ?? webSocketProtocolOf)(url);
}
