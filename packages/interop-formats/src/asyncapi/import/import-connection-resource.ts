import {
    type AuthMapping,
    authNamed,
    CONNECTION_BESIDE,
    type ConnectionBeside,
    connectionClaimFingerprint,
    degradation,
    type Degradation,
    filledInNotes,
    type ImportResource,
    type InteropDocument,
    type InteropServer,
    isRecord,
} from '@mandor/interop-core';
import type { ConcreteAuth } from '@mandor/schema';

import { type SendingTransport, transportOfServer } from '../document/transport-of-channel.js';
import { mqttSettingsOf } from './mqtt-settings.js';
import { stompSettingsOf } from './stomp-settings.js';

/** Where the server comes from: its document, the id it takes on disk and the schemes it names. */
export type ServerContext = {
    sourceId: string;
    route: string;
    security: InteropDocument['security'];
    /** What the server says the connection was, when Mandor wrote it. */
    beside?: ConnectionBeside | undefined;
    /** The id of the environment that is the connection's own. */
    environmentId?: string | undefined;
    /** The rows the channels say it sends, for a server nobody wrote its connection beside. */
    bound?: Pick<ConnectionBeside, 'headers' | 'params'> | undefined;
};

/**
 * The connection one server becomes. The protocol chooses the transport — and the url has to
 * speak that transport's scheme, because Socket.IO dials http(s) while a websocket dials
 * ws(s) and a broker mqtt(s) or stomp(s). A protocol Mandor cannot dial yet still enters, as websocket, saying so: dropping
 * the endpoint would be dropping the service's front door.
 */
export function connectionResourceOf(
    server: InteropServer,
    { sourceId, route, security, beside, environmentId, bound = {} }: ServerContext,
): ImportResource {
    const transport = transportOfServer(server);
    const { auth = beside?.auth, degradations } = authOf(server.security, security);
    const named = withVariablesNamed(server);
    const { extras, said } = SAID_BY_SERVER[transport](server);
    const fields = {
        // The keys of the document go first: none of them writes over what the connection owns.
        ...extras,
        ...bound,
        ...said,
        ...settingsOf(beside),
        name: server.name,
        url: beside?.url ?? ADDRESSES[transport](addressOf(named)),
        transport,
        ...(environmentId === undefined ? {} : { environmentId }),
        ...(server.description === undefined ? {} : { description: server.description }),
        ...(auth === undefined ? {} : { auth }),
    };

    return {
        place: 'connection',
        itemKind: null,
        // The route is the id the connection will take on disk: the same server name meets
        // the same file again on a re-import, which is what makes the second pass an update.
        route,
        name: server.name,
        fields,
        origin: {
            kind: 'asyncapi',
            sourceId,
            fingerprint: connectionClaimFingerprint(server.name, fields),
        },
        degradations: [
            ...protocolNotesOf(server, transport),
            // Beside a connection Mandor wrote, the values go to environments: none is filled in.
            ...(beside === undefined ? filledInNotes(named) : []),
            ...degradations,
        ],
    };
}

/** What a server says of its connection in its own words, and the keys that ride along as loose. */
type Said = { extras: Record<string, unknown>; said: Record<string, unknown> };

function looseOf({ extras }: InteropServer): Said {
    const loose = Object.entries(extras).filter(([key]) => key !== CONNECTION_BESIDE);

    return { extras: Object.fromEntries(loose), said: {} };
}

/** The `mqtt` binding becomes the settings of the connection, so it does not ride along too. */
function brokerOf(server: InteropServer): Said {
    const { extras } = looseOf(server);
    const { bindings, ...rest } = extras;
    const mqtt = mqttSettingsOf(server);
    const others = Object.entries(isRecord(bindings) ? bindings : {}).filter(
        ([key]) => key !== 'mqtt',
    );

    return {
        extras: others.length === 0 ? rest : { ...rest, bindings: Object.fromEntries(others) },
        said: mqtt === undefined ? {} : { mqtt },
    };
}

/** The version a STOMP server speaks becomes the one the connection asks for. */
function versionedOf(server: InteropServer): Said {
    const stomp = stompSettingsOf(server);

    return { ...looseOf(server), said: stomp === undefined ? {} : { stomp } };
}

const SAID_BY_SERVER: Readonly<Record<SendingTransport, (server: InteropServer) => Said>> = {
    mqtt: brokerOf,
    socketio: looseOf,
    stomp: versionedOf,
    websocket: looseOf,
};

function protocolNotesOf({ protocol }: InteropServer, transport: SendingTransport): Degradation[] {
    const isDialed = transport !== 'websocket' || protocol === 'ws' || protocol === 'wss';

    return isDialed ? [] : [degradation('protocolAsWebsocket', { protocol })];
}

/**
 * The auth of the handshake. The schemes a server names are alternatives, so the first one Mandor
 * holds is enough; with none of them, each says why.
 */
function authOf(
    names: readonly string[],
    schemes: InteropDocument['security'],
): { auth: ConcreteAuth | undefined; degradations: Degradation[] } {
    const mappings = names.map((name) => authNamed(name, schemes));
    const held = mappings.find((mapping) => 'auth' in mapping);

    return held === undefined
        ? { auth: undefined, degradations: mappings.flatMap(reasonOf) }
        : { auth: held.auth, degradations: [] };
}

function reasonOf(mapping: AuthMapping): Degradation[] {
    return 'reason' in mapping ? [mapping.reason] : [];
}

/** A variable the document gives no value for is one of the environment, as a person writes it. */
function withVariablesNamed(server: InteropServer): InteropServer {
    const variables = Object.fromEntries(
        Object.entries(server.variables).map(([name, variable]) => [
            name,
            { ...variable, default: variable.default || `{{${name}}}` },
        ]),
    );

    return { ...server, variables };
}

/**
 * The address with the value of each variable the server declares, which leaves it ready to dial:
 * no environment enters with a collection. Any other brace is text.
 */
function addressOf({ url, variables }: InteropServer): string {
    return url.replace(/\{([^{}]+)\}/gu, (written, name: string) => {
        const variable = Object.hasOwn(variables, name) ? variables[name] : undefined;

        if (variable === undefined) {
            return written;
        }

        return variable.default;
    });
}

/** What Socket.IO dials for each scheme a document says for it: it speaks http, and a document does not say so. */
const DIALED: ReadonlyMap<string, string> = new Map([
    ['ws', 'http'],
    ['wss', 'https'],
    ['socket.io', 'https'],
    ['socketio', 'https'],
]);

/** The scheme a broker is dialed with, for the protocols that are no scheme of an address. */
const BROKER_DIALED: ReadonlyMap<string, string> = new Map([
    ['mqtt5', 'mqtt'],
    ['secure-mqtt', 'mqtts'],
]);

function brokerUrlOf(url: string): string {
    return url.replace(/^[a-z0-9-]+(?=:\/\/)/u, (scheme) => BROKER_DIALED.get(scheme) ?? scheme);
}

/** The address each transport dials. */
const ADDRESSES: Readonly<Record<SendingTransport, (address: string) => string>> = {
    mqtt: brokerUrlOf,
    socketio: httpUrlOf,
    stomp: asWritten,
    websocket: asWritten,
};

function asWritten(address: string): string {
    return address;
}

function httpUrlOf(url: string): string {
    return url.replace(/^[a-z.]+(?=:\/\/)/u, (scheme) => DIALED.get(scheme) ?? scheme);
}

/** The rows and dialing settings written beside the server, each only when it was. */
function settingsOf(beside: ConnectionBeside | undefined): Record<string, unknown> {
    const { headers, params, socketio, websocket, mqtt, stomp, subscriptions } = beside ?? {};
    const rows = { headers, params, subscriptions };
    const written = Object.entries({ ...rows, socketio, websocket, mqtt, stomp });

    return Object.fromEntries(written.filter(([, value]) => value !== undefined));
}
