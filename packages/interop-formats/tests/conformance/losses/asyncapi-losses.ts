import { wentWith } from '../support/change-tests.js';
import { row, type LossRow } from '../support/loss-path.js';

/** What a security scheme does not carry of an auth: its credentials and the details of its flow. */
const AUTH_DETAILS = [
    'audience',
    'clientAuth',
    'clientId',
    'clientSecret',
    'password',
    'prefix',
    'redirectPort',
    'username',
] as const;

/**
 * What AsyncAPI does not keep of the sample of Realtime, field family by field family: each is a
 * difference between the sample and what is read back, and each is a loss the format declares,
 * in an outline note before the export or in a degradation when it is read. A document has no
 * levels: its folders are tags, only the first one stays, and what a level decides is not
 * written at all. It opens on one collection and takes along the connections of the workspace,
 * each as a server, and its docs, which are read back in the description of the collection.
 */
export const ASYNCAPI_LOSSES: readonly LossRow[] = [
    row('connections[]', { note: 'noGraphqlSockets' }, wentWith('transport', 'graphql')),
    row('connections[]', { note: 'noEventStreams' }, wentWith('transport', 'sse')),
    row('connections[]', { note: 'noGrpcConnections' }, wentWith('transport', 'grpc')),
    row('connections[].auth', { note: 'connectionCredentialsDropped' }),
    // An AWS signature has no scheme: not even its kind leaves.
    row('connections[].auth', { note: 'connectionAuthDropped' }, wentWith('type', 'awsv4')),
    ...AUTH_DETAILS.map((name) =>
        row(`connections[].auth.${name}`, { note: 'connectionCredentialsDropped' }),
    ),
    row('connections[].autoConnect', { note: 'connectionDialingDropped' }),
    row('connections[].handshake', { note: 'connectionDialingDropped' }),
    row('connections[].keepalive', { note: 'connectionDialingDropped' }),
    row('connections[].retry', { note: 'connectionDialingDropped' }),
    row('connections[].scripts', { note: 'connectionAsServer' }),
    // The settings travel beside the server: of the handshake auth, a literal value does not.
    row('connections[].socketio.auth.usuario', { note: 'connectionCredentialsDropped' }),
    row('connections[].socketio.disabledAuth.viejo', { note: 'connectionCredentialsDropped' }),
    row('connections[].mqtt.verifyCertificate', { note: 'connectionDialingDropped' }),
    row('connections[].socketio.verifyCertificate', { note: 'connectionDialingDropped' }),
    row('connections[].stomp.verifyCertificate', { note: 'connectionDialingDropped' }),
    row('connections[].websocket.verifyCertificate', { note: 'connectionDialingDropped' }),
    row('docs', { note: 'docInDescription' }),
    // The environment a connection names comes back with what its address takes from it.
    row('environments', { note: 'connectionAsServer' }),
    row('levels[].settings.description', { note: 'docInDescription' }),
    row('items[]', { note: 'noGraphqlOperations' }, wentWith('kind', 'operation')),
    row('items[]', { note: 'noGrpcConnections' }, wentWith('kind', 'grpc-message')),
    row('items[].at', { note: 'foldersFlattened' }),
    row('items[].at', { note: 'collectionNameAsFolder' }),
    row('items[].body.expectAck', { note: 'acknowledgementDropped' }),
    row('levels[]', { note: 'foldersFlattened' }),
    row('levels[+]', { note: 'collectionNameAsFolder' }),
    row('levels[].settings.scripts', { note: 'scriptsNotCarried' }),
    row('levels[].settings.variables', { note: 'noVariables' }),
];
