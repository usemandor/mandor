import { wentWith } from '../support/change-tests.js';
import { row, type LossRow } from '../support/loss-path.js';

const REQUEST = 'collections[].…items[].body';

/** The rows of a table of a request that Insomnia has no place for the type, the schema or the demand of. */
const TABLES = ['query', 'headers', 'pathParams', 'body.fields'] as const;

/**
 * What Insomnia does not keep of the sample of Request, field family by field family: each is a
 * difference between the sample and what is read back, and each is a loss the format declares, in
 * an outline note before the export or in a degradation when it is read.
 */
export const INSOMNIA_SYNC_LOSSES: readonly LossRow[] = [
    // A document has no place for a model: its models leave with the schemas.
    row('models', { note: 'schemasDropped' }),
    ...TABLES.flatMap((table) => [
        row(`${REQUEST}.${table}[].meta`, { note: 'lineDetailsDropped' }),
        row(`${REQUEST}.${table}[].required`, { note: 'lineDetailsDropped' }),
        row(`${REQUEST}.${table}[].schema`, { note: 'schemasDropped' }),
    ]),
    row(`${REQUEST}.query[].explode`, { note: 'lineDetailsDropped' }),
    row(`${REQUEST}.bodyRequired`, { note: 'bodyOptionalDropped' }),
    ...['authority', 'connectTimeoutMs', 'deadlineMs', 'includeDefaults', 'keepaliveMs'].map(
        (key) => row(`${REQUEST}.grpc.${key}`, { note: 'settingsDropped' }),
    ),
    row(`${REQUEST}.grpc.definition`, { note: 'protoDropped' }),
    row('grpcDefinitions', { note: 'protoDropped' }),
    row(`${REQUEST}.scripts`, { note: 'scriptsNotCarried' }),
    row(`${REQUEST}.summary`, { note: 'summaryDropped' }),
    row(`${REQUEST}.operationId`, { note: 'operationIdDropped' }),
    row(`${REQUEST}.pathParams[].description`, { note: 'pathParamDetailsDropped' }),
    row(`${REQUEST}.pathParams[].enabled`, { note: 'pathParamDetailsDropped' }),
    row(`${REQUEST}.body.fields[].value`, { degradation: 'fileFieldToCopy' }),
    row(`${REQUEST}.body.fields[].contentType`, { note: 'fileFieldTypeDropped' }),
    row(`${REQUEST}.body.file`, { degradation: 'fileToCopy' }),
    // Which file a person chose is said by no format: the same advice asks them to choose again.
    row(`${REQUEST}.body.fields[].local.id`, { degradation: 'fileFieldToCopy' }),
    row(`${REQUEST}.body.local.id`, { degradation: 'fileToCopy' }),
    row(`${REQUEST}.auth.in`, { note: 'authDetailsDropped' }),
    row(`${REQUEST}.auth.name`, { note: 'authDetailsDropped' }),
    row(`${REQUEST}.bodySchema`, { note: 'schemasDropped' }),
    row(`${REQUEST}.schema`, { note: 'graphqlSchemaDropped' }),
    row(`${REQUEST}.examples`, { note: 'examplesDropped' }),
    // Insomnia keeps no answers, and those of a level would have gone on its requests.
    row('collections[].…items[].tags', { note: 'tagsDropped' }),
    row(`${REQUEST}.settings`, { note: 'settingsDropped' }),
    row(`${REQUEST}.settings.followAuthorizationOnRedirect`, { note: 'settingsDropped' }),
    row(`${REQUEST}.settings.httpVersion`, { note: 'settingsDropped' }),
    row(`${REQUEST}.settings.keepMethodOnRedirect`, { note: 'settingsDropped' }),
    row(`${REQUEST}.settings.maxRedirects`, { note: 'settingsDropped' }),
    row(`${REQUEST}.settings.maxResponseSizeMiB`, { note: 'settingsDropped' }),
    row(`${REQUEST}.settings.timeoutMs`, { note: 'settingsDropped' }),
    row(`${REQUEST}.settings.tlsCiphers`, { note: 'settingsDropped' }),
    row(`${REQUEST}.settings.tlsMaxVersion`, { note: 'settingsDropped' }),
    row(`${REQUEST}.settings.tlsMinVersion`, { note: 'settingsDropped' }),
    row(`${REQUEST}.settings.validateTls`, { note: 'settingsDropped' }),
    row(`${REQUEST}.scripts.onBeforeRequest`, { note: 'disabledScriptsDropped' }),
    row(`${REQUEST}.scripts.onResponse`, { note: 'disabledScriptsDropped' }),
    row(`${REQUEST}.headers`, { note: 'headersMovedDown' }),
    row(`${REQUEST}.headers[+]`, { note: 'headersMovedDown' }),
    row(`${REQUEST}.auth`, { note: 'authMovedDown' }),
    row('collections[].settings.auth', { note: 'authMovedDown' }),
    row('collections[].settings.headers', { note: 'headersMovedDown' }),
    row('collections[].…settings.headers[+]', { note: 'headersMovedDown' }),
    row('collections[].…settings.headers[].meta', { note: 'lineDetailsDropped' }),
    row('collections[].…settings.headers[].required', { note: 'lineDetailsDropped' }),
    row('collections[].…settings.headers[].schema', { note: 'schemasDropped' }),
    row('collections[].settings.scripts', { note: 'scriptsNotCarried' }),
    row('collections[].…settings.scripts', { note: 'disabledScriptsDropped' }),
    row(
        'collections[].…settings.variables[]',
        { note: 'disabledVariablesDropped' },
        wentWith('enabled', false),
    ),
    row('collections[].settings.variables', { note: 'globalsMovedDown' }),
    row('collections[].settings.variables[+]', { note: 'globalsMovedDown' }),
    row(
        'environments[].variables[]',
        { note: 'disabledVariablesDropped' },
        wentWith('enabled', false),
    ),
    row('environments[].variables[].secret', { note: 'secretMarkDropped' }),
    row('globals', { note: 'globalsMovedDown' }),
    row('auth', { note: 'authMovedDown' }),
    row('docs', { note: 'noWorkspaceNotes' }),
    row('graphqlSchemas', { note: 'graphqlSchemaDropped' }),
    row('name', { note: 'workspaceNameDropped' }),
];

/** The rows of the headers and of the query a connection dials with, which Insomnia has no place for the details of. */
const CONNECTION_TABLES = ['headers', 'params'] as const;

/**
 * What Insomnia does not keep of the sample of Realtime. The WebSocket connections it keeps, with
 * their rows and their auth; what only a connection of Mandor holds, and the messages, it says.
 */
export const INSOMNIA_ASYNC_LOSSES: readonly LossRow[] = [
    // A document has no place for a model: its models leave with the schemas.
    row('models', { note: 'schemasDropped' }),
    ...CONNECTION_TABLES.flatMap((table) => [
        row(`connections[].${table}[].meta`, { note: 'lineDetailsDropped' }),
        row(`connections[].${table}[].required`, { note: 'lineDetailsDropped' }),
        row(`connections[].${table}[].schema`, { note: 'schemasDropped' }),
    ]),
    row('connections[]', { note: 'socketioOwnKind' }, wentWith('transport', 'socketio')),
    row('connections[]', { note: 'noGraphqlSockets' }, wentWith('transport', 'graphql')),
    row('connections[]', { note: 'noMqtt' }, wentWith('transport', 'mqtt')),
    row('connections[]', { note: 'noStomp' }, wentWith('transport', 'stomp')),
    row('connections[]', { note: 'noGrpcConnections' }, wentWith('transport', 'grpc')),
    // A definition of Realtime is the one a gRPC connection calls through: it leaves with none.
    row('grpcDefinitions', { note: 'noGrpcConnections' }),
    row('connections[].auth', { note: 'authMovedDown' }),
    row('connections[].autoConnect', { note: 'connectionSettingsDropped' }),
    row('connections[].environmentId', { note: 'connectionSettingsDropped' }),
    row('connections[].handshake', { note: 'connectionSettingsDropped' }),
    row('connections[].keepalive', { note: 'connectionSettingsDropped' }),
    row('connections[].retry', { note: 'connectionSettingsDropped' }),
    row('connections[].websocket.maximumMessageSizeKiB', { note: 'connectionSettingsDropped' }),
    row('connections[].websocket.verifyCertificate', { note: 'connectionSettingsDropped' }),
    row('connections[].sse', { note: 'connectionSettingsDropped' }),
    row('connections[].scripts', { note: 'scriptsNotCarried' }),
    row('collections[].…items', { note: 'noWebsocketMessages' }),
    row('collections[].…sequence', { note: 'noWebsocketMessages' }),
    row('collections[].settings.scripts', { note: 'scriptsNotCarried' }),
    row('collections[].…settings.scripts', { note: 'disabledScriptsDropped' }),
    row(
        'collections[].…settings.variables[]',
        { note: 'disabledVariablesDropped' },
        wentWith('enabled', false),
    ),
    row('collections[].settings.variables', { note: 'globalsMovedDown' }),
    row('collections[].…settings.variables[+]', { note: 'globalsMovedDown' }),
    row(
        'environments[].variables[]',
        { note: 'disabledVariablesDropped' },
        wentWith('enabled', false),
    ),
    row('environments[].variables[].secret', { note: 'secretMarkDropped' }),
    row('globals', { note: 'globalsMovedDown' }),
    row('auth', { note: 'authMovedDown' }),
    row('docs', { note: 'noWorkspaceNotes' }),
    // The saved schemas serve the GraphQL connections, which leave, and the schemas with them.
    row('graphqlSchemas', { note: 'noGraphqlSockets' }),
    row('name', { note: 'workspaceNameDropped' }),
];
