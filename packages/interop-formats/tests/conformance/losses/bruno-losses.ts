import { cameWith, headerCame, wentWith } from '../support/change-tests.js';
import { row, type LossRow } from '../support/loss-path.js';

const REQUEST = 'collections[].…items[].body';
const EXAMPLE = `${REQUEST}.examples[].request`;

/** The rows a request or what an example changes of it keeps in tables: Bruno has no place for the type, the schema or the demand of one. */
const TABLES = ['query', 'headers', 'pathParams', 'body.fields'] as const;

/** Where the tables of a request are: the request itself, and what each of its examples changes of it. */
const HOLDERS = [REQUEST, EXAMPLE] as const;

/** What Bruno does not keep of the settings of a request. */
const SETTINGS = [
    'httpVersion',
    'keepMethodOnRedirect',
    'maxResponseSizeMiB',
    'tlsCiphers',
    'tlsMaxVersion',
    'tlsMinVersion',
    'useCookieJar',
    'validateTls',
] as const;

/**
 * What Bruno does not keep of the sample of Request, field family by field family: each is a
 * difference between the sample and what is read back, and each is a loss the format declares, in
 * an outline note before the export or in a degradation when it is read.
 */
export const BRUNO_SYNC_LOSSES: readonly LossRow[] = [
    // A document has no place for a model: its models leave with the schemas.
    row('models', { note: 'schemasDropped' }),
    ...HOLDERS.flatMap((holder) =>
        TABLES.flatMap((table) => [
            row(`${holder}.${table}[].meta`, { note: 'lineDetailsDropped' }),
            row(`${holder}.${table}[].required`, { note: 'lineDetailsDropped' }),
            row(`${holder}.${table}[].schema`, { note: 'schemasDropped' }),
        ]),
    ),
    row(`${REQUEST}.query[].explode`, { note: 'lineDetailsDropped' }),
    row(`${REQUEST}.bodyRequired`, { note: 'bodyOptionalDropped' }),
    row(`${REQUEST}.summary`, { note: 'summaryDropped' }),
    row(`${REQUEST}.operationId`, { note: 'operationIdDropped' }),
    row(`${REQUEST}.body.fields[].value`, { degradation: 'fileFieldToCopy' }),
    row(`${REQUEST}.body.file`, { degradation: 'fileToCopy' }),
    row(`${EXAMPLE}.body.fields[].value`, { degradation: 'fileFieldToCopy' }),
    row(`${EXAMPLE}.body.file`, { degradation: 'fileToCopy' }),
    // Which file a person chose is said by no format: the same advice asks them to choose again.
    // The request reads back with the id each of its files is chosen under, and an example
    // with none.
    row(`${REQUEST}.body.fields[].local.id`, { degradation: 'fileFieldToCopy' }),
    row(`${REQUEST}.body.local.id`, { degradation: 'fileToCopy' }),
    row(`${EXAMPLE}.body.fields[].local`, { degradation: 'fileFieldToCopy' }),
    row(`${EXAMPLE}.body.local`, { degradation: 'fileToCopy' }),
    row(`${REQUEST}.auth.in`, { note: 'authDetailsDropped' }),
    row(`${REQUEST}.auth.name`, { note: 'authDetailsDropped' }),
    row(`${REQUEST}.auth.prefix`, { note: 'authDetailsDropped' }),
    row(`${REQUEST}.auth.value`, { note: 'authDetailsDropped' }),
    row(`${REQUEST}.bodySchema`, { note: 'schemasDropped' }),
    row(`${REQUEST}.examples[].schema`, { note: 'schemasDropped' }),
    row(`${REQUEST}.examples[].description`, { note: 'exampleDetailsDropped' }),
    row(`${REQUEST}.examples[].responseDescription`, { note: 'exampleDetailsDropped' }),
    // An answer that does not say its type, or a cookie, gets the header that says it.
    row(
        `${REQUEST}.examples[].headers`,
        { note: 'exampleTypeAsHeader' },
        headerCame('content-type'),
    ),
    row(
        `${REQUEST}.examples[].headers[+]`,
        { note: 'exampleCookiesAsHeaders' },
        headerCame('set-cookie'),
    ),
    row(`${REQUEST}.schema`, { note: 'graphqlSchemaDropped' }),
    ...['authority', 'connectTimeoutMs', 'deadlineMs', 'includeDefaults', 'keepaliveMs'].map(
        (key) => row(`${REQUEST}.grpc.${key}`, { note: 'settingsDropped' }),
    ),
    row(`${REQUEST}.grpc.definition`, { note: 'protoDropped' }),
    row('grpcDefinitions', { note: 'protoDropped' }),
    row(`${REQUEST}.graphql.operationName`, { note: 'operationNameDropped' }),
    row(`${REQUEST}.examples`, { note: 'examplesDropped' }),
    row(`${REQUEST}.examples[].headers[].description`, { note: 'exampleDetailsDropped' }),
    row(`${REQUEST}.examples[].headers[].schema`, { note: 'exampleDetailsDropped' }),
    ...SETTINGS.map((name) => row(`${REQUEST}.settings.${name}`, { note: 'settingsDropped' })),
    // A request that decides only what Bruno has no setting for loses the whole record.
    row(`${REQUEST}.settings`, { note: 'settingsDropped' }),
    row(`${EXAMPLE}.auth`, { note: 'exampleDetailsDropped' }),
    row(`${EXAMPLE}.settings`, { note: 'exampleDetailsDropped' }),
    row(`${REQUEST}.scripts.onBeforeRequest`, { note: 'disabledScriptsDropped' }),
    row(`${REQUEST}.scripts.onResponse`, { note: 'disabledScriptsDropped' }),
    row('collections[].settings.auth', { note: 'authMovedDown' }),
    row('collections[].settings.scripts.onResponse', { note: 'disabledScriptsDropped' }),
    row('collections[].…settings.scripts', { note: 'disabledScriptsDropped' }),
    row('collections[].…settings.headers[].meta', { note: 'lineDetailsDropped' }),
    row('collections[].…settings.headers[].required', { note: 'lineDetailsDropped' }),
    row('collections[].…settings.headers[].schema', { note: 'schemasDropped' }),
    row('collections[].settings.variables', { note: 'globalsMovedDown' }),
    row('collections[].settings.variables[+]', { note: 'globalsMovedDown' }),
    row('globals', { note: 'globalsMovedDown' }),
    row('auth', { note: 'authMovedDown' }),
    row('docs', { note: 'noWorkspaceNotes' }),
    row('graphqlSchemas', { note: 'graphqlSchemaDropped' }),
    row('name', { note: 'workspaceNameDropped' }),
];

/** The rows of the headers and of the query a connection dials with, which Bruno has no place for the details of. */
const CONNECTION_TABLES = ['headers', 'params'] as const;

/**
 * What Bruno does not keep of the sample of Realtime. The WebSocket connections it keeps, with
 * their rows and their auth; what only a connection of Mandor holds, and the messages, it says.
 */
export const BRUNO_ASYNC_LOSSES: readonly LossRow[] = [
    // A document has no place for a model: its models leave with the schemas.
    row('models', { note: 'schemasDropped' }),
    ...CONNECTION_TABLES.flatMap((table) => [
        row(`connections[].${table}[].meta`, { note: 'lineDetailsDropped' }),
        row(`connections[].${table}[].required`, { note: 'lineDetailsDropped' }),
        row(`connections[].${table}[].schema`, { note: 'schemasDropped' }),
    ]),
    row('connections[]', { note: 'noSocketio' }, wentWith('transport', 'socketio')),
    row('connections[]', { note: 'noGraphqlSockets' }, wentWith('transport', 'graphql')),
    row('connections[]', { note: 'noEventStreams' }, wentWith('transport', 'sse')),
    row('connections[]', { note: 'noMqtt' }, wentWith('transport', 'mqtt')),
    row('connections[]', { note: 'noStomp' }, wentWith('transport', 'stomp')),
    row('connections[]', { note: 'noGrpcConnections' }, wentWith('transport', 'grpc')),
    // A definition of Realtime is the one a gRPC connection calls through: it leaves with none.
    row('grpcDefinitions', { note: 'noGrpcConnections' }),
    row('connections[].auth', { note: 'authMovedDown' }),
    row('connections[].auth.in', { note: 'authDetailsDropped' }),
    row('connections[].auth.name', { note: 'authDetailsDropped' }),
    row('connections[].auth.prefix', { note: 'authDetailsDropped' }),
    row('connections[].auth.value', { note: 'authDetailsDropped' }),
    row('connections[].autoConnect', { note: 'connectionSettingsDropped' }),
    row('connections[].environmentId', { note: 'connectionSettingsDropped' }),
    row('connections[].handshake', { note: 'connectionSettingsDropped' }),
    row('connections[].keepalive', { note: 'connectionSettingsDropped' }),
    row('connections[].retry', { note: 'connectionSettingsDropped' }),
    row('connections[].websocket.maximumMessageSizeKiB', { note: 'connectionSettingsDropped' }),
    row('connections[].websocket.verifyCertificate', { note: 'connectionSettingsDropped' }),
    row('connections[].scripts', { note: 'scriptsNotCarried' }),
    row('connections[].params[]', { note: 'connectionQueryOffDropped' }),
    row('connections[].params[].description', { note: 'lineDetailsDropped' }),
    // A message lives inside a connection, called after it: it comes back in the first collection,
    // under another name, and the details beside its title and its payload do not travel.
    row('collections[].…items', { note: 'messagesInConnectionOfName' }),
    row(
        'collections[].…items[]',
        { note: 'messagesInConnectionOfName' },
        wentWith('kind', 'message'),
    ),
    row('collections[].…items[]', { note: 'noSocketio' }, wentWith('kind', 'socketio')),
    row('collections[].…items[]', { note: 'noMqtt' }, wentWith('kind', 'mqtt')),
    row(
        'collections[].…items[+]',
        { note: 'messagesInConnectionOfName' },
        cameWith('kind', 'message'),
    ),
    row('collections[].…sequence', { note: 'messagesInConnectionOfName' }),
    row('collections<order>', { note: 'collectionsByName' }),
    row('collections[].settings.scripts.onResponse', { note: 'disabledScriptsDropped' }),
    row('collections[].…settings.scripts', { note: 'disabledScriptsDropped' }),
    row('collections[].settings.variables', { note: 'globalsMovedDown' }),
    row('collections[].settings.variables[+]', { note: 'globalsMovedDown' }),
    row('globals', { note: 'globalsMovedDown' }),
    row('auth', { note: 'authMovedDown' }),
    row('docs', { note: 'noWorkspaceNotes' }),
    row('graphqlSchemas', { note: 'noGraphqlSockets' }),
    row('name', { note: 'workspaceNameDropped' }),
];
