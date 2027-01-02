import type { Connection } from '@mandor/schema';

import { GRPC_OPTIONS } from './full-async-grpc.js';
import { STOMP_OPTIONS } from './full-async-stomp.js';
import { AUTHS, fullLine, line, sampleLines, script } from './support/sample-parts.js';

const URLS = {
    websocket: 'wss://api.pasarela.test/ws',
    socketio: 'https://api.pasarela.test',
    graphql: 'wss://api.pasarela.test/graphql',
    sse: 'https://api.pasarela.test/eventos',
    mqtt: 'mqtts://broker.pasarela.test:8883',
    stomp: 'stomps://broker.pasarela.test:61614',
    grpc: 'grpcs://api.pasarela.test:443',
} as const;

function connection(
    id: string,
    transport: Connection['transport'],
    extras: Partial<Connection>,
): Connection {
    return {
        id,
        name: `Conexión ${id}`,
        transport,
        url: URLS[transport],
        headers: [],
        environmentId: null,
        ...extras,
    };
}

/** What every connection can say beside its settings of transport: all of it, away from the defaults. */
const COMMON: Partial<Connection> = {
    headers: [...sampleLines('h'), line('Authorization', 'Bearer {{token}}')],
    params: [
        ...sampleLines('p'),
        fullLine('sala', 'string', { enabled: true }),
        line('p-sin-igual', '', { bare: true }),
    ],
    environmentId: 'produccion',
    description: 'Lo que hace esta conexión.\n\nCon **markdown** y ñandúes.',
    autoConnect: true,
    retry: { attempts: 3, enabled: false, initialWaitMs: 250, maximumWaitMs: 4000, spread: 0.5 },
    keepalive: { enabled: false, intervalMs: 15_000, pongTimeoutMs: 5000 },
    handshake: { timeoutMs: 8000, encodeUrl: false },
    scripts: {
        onBeforeConnect: script("mandor.variables.set('inicio', Date.now());", true),
        onConnect: script('// al conectar', false),
        onMessage: script('// en cada mensaje', true),
    },
};

function socketio(
    engineTransport: 'websocket-only' | 'polling-only' | 'polling-then-upgrade',
    version: 'v4' | 'v2',
): Partial<Connection> {
    return {
        socketio: {
            namespace: '/admin',
            enginePath: '/ws-motor',
            engineTransport,
            auth: { token: '{{token}}', usuario: 'ana' },
            disabledAuth: { viejo: 'x' },
            ackTimeoutMs: 5000,
            version,
            maximumMessageSizeKiB: 512,
            verifyCertificate: false,
        },
    };
}

function graphql(protocol: 'auto' | 'graphql-transport-ws' | 'graphql-ws'): Partial<Connection> {
    return {
        graphql: {
            protocol,
            connectionParams: '{"token":"{{token}}"}',
            ackTimeoutMs: 4000,
            schema: 'pasarela',
        },
    };
}

const WEBSOCKET_OPTIONS: Partial<Connection> = {
    websocket: {
        maximumMessageSizeKiB: 2048,
        subprotocols: ['json', 'v2.chat'],
        verifyCertificate: false,
    },
};

/** Everything an MQTT connection can say, and a subscription of each colour and each way to ask. */
const MQTT_OPTIONS: Partial<Connection> = {
    mqtt: {
        version: '5',
        clientId: 'pasarela-{{sala}}',
        cleanStart: false,
        sessionExpirySeconds: 3600,
        keepaliveSeconds: 30,
        will: {
            topic: 'pasarela/estado',
            payload: 'caída',
            qos: 1,
            retain: true,
            delaySeconds: 5,
        },
        userProperties: sampleLines('u'),
        alpn: ['mqtt', 'x-amzn-mqtt-ca'],
        maximumMessageSizeKiB: 512,
        verifyCertificate: false,
    },
    subscriptions: [
        {
            destination: 'planta/+/temperatura',
            enabled: true,
            color: 'red',
            mqtt: { qos: 0, noLocal: true, retainAsPublished: true, retainHandling: 0 },
        },
        {
            destination: 'planta/{{sala}}/#',
            enabled: false,
            color: 'orange',
            mqtt: { qos: 1, noLocal: false, retainAsPublished: false, retainHandling: 1 },
        },
        {
            destination: '$share/pasarela/avisos',
            enabled: true,
            color: 'green',
            mqtt: { qos: 2, retainHandling: 2 },
        },
        { destination: 'azul', enabled: true, color: 'blue' },
        { destination: 'violeta', enabled: true, color: 'violet' },
    ],
};

function mqttThree(qos: 0 | 2): Partial<Connection> {
    return {
        mqtt: {
            version: '3.1.1',
            cleanStart: true,
            will: { topic: 'pasarela/estado', payload: 'caída', qos, retain: false },
        },
    };
}

/**
 * A connection for each auth the domain knows, and across them each transport, each protocol of
 * GraphQL and each engine of Socket.IO. The first one says everything a connection can say.
 */
export const ASYNC_CONNECTIONS: readonly Connection[] = [
    connection('ws-completa', 'websocket', {
        ...COMMON,
        ...WEBSOCKET_OPTIONS,
        auth: AUTHS.inherit,
    }),
    connection('sio-websocket', 'socketio', {
        ...COMMON,
        ...socketio('websocket-only', 'v4'),
        auth: AUTHS.none,
    }),
    connection('gql-transport', 'graphql', {
        ...COMMON,
        ...graphql('graphql-transport-ws'),
        auth: AUTHS.basic,
    }),
    connection('ws-bearer', 'websocket', { auth: AUTHS.bearer }),
    connection('sio-polling', 'socketio', {
        ...socketio('polling-only', 'v2'),
        auth: AUTHS.apikeyHeader,
    }),
    connection('gql-ws', 'graphql', { ...graphql('graphql-ws'), auth: AUTHS.apikeyQuery }),
    connection('ws-cookie', 'websocket', { auth: AUTHS.apikeyCookie }),
    connection('sio-upgrade', 'socketio', {
        ...socketio('polling-then-upgrade', 'v4'),
        auth: AUTHS.apikeySubprotocol,
    }),
    connection('gql-auto', 'graphql', { ...graphql('auto'), auth: AUTHS.digest }),
    connection('ws-aws', 'websocket', { auth: AUTHS.awsv4 }),
    connection('ws-oauth-basic', 'websocket', { auth: AUTHS.oauthClientBasic }),
    connection('ws-oauth-body', 'websocket', { auth: AUTHS.oauthClientBody }),
    connection('ws-oauth-pkce', 'websocket', { auth: AUTHS.oauthPkce }),
    connection('sse-completa', 'sse', {
        ...COMMON,
        sse: { maximumMessageSizeKiB: 512, verifyCertificate: false },
        auth: AUTHS.bearer,
    }),
    connection('mqtt-completa', 'mqtt', { ...COMMON, ...MQTT_OPTIONS, auth: AUTHS.basic }),
    connection('mqtt-tres', 'mqtt', { ...mqttThree(0), auth: AUTHS.none }),
    connection('mqtt-tres-dos', 'mqtt', { ...mqttThree(2), auth: AUTHS.none }),
    connection('stomp-completa', 'stomp', { ...COMMON, ...STOMP_OPTIONS, auth: AUTHS.basic }),
    connection('stomp-uno-uno', 'stomp', { stomp: { version: '1.1' } }),
    connection('stomp-uno-cero', 'stomp', { stomp: { version: '1.0' } }),
    connection('stomp-negociada', 'stomp', { stomp: { version: 'negotiate' } }),
    connection('grpc-completa', 'grpc', { ...COMMON, ...GRPC_OPTIONS, auth: AUTHS.bearer }),
];
