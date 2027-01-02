// The only barrel in the package. It states the public API and nothing else:
// inside the package every module imports the file that defines the symbol.

export type { ApiKeyPlacement } from './auth/api-key-placement.js';
export type {
    ApiKeyAuth,
    AuthConfig,
    AwsSigV4Auth,
    BasicAuth,
    BearerAuth,
    ConcreteAuth,
    DigestAuth,
    OAuth2ClientCredentials,
    OAuth2CodePkce,
} from './auth/auth-config.js';
export type { AuthChainLevel } from './auth/auth-chain-level.js';
export { authChainOf } from './auth/auth-chain-of.js';
export {
    agentAuthConfigSchema,
    authConfigSchema,
    concreteAuthSchema,
    redirectPortSchema,
} from './auth/auth-config-schema.js';
export type { AuthPlace } from './auth/auth-place.js';

export {
    DEFAULT_NETWORK_SETTINGS,
    HOST_PATTERN,
    networkSettingsSchema,
    PROXY_MODES,
    type ClientCertificate,
    type NetworkSettings,
    type ProxyMode,
    type ProxySettings,
} from './network/network-settings.js';

export { collectionItemPaths } from './collection/collection-item-paths.js';
export { type CollectionPlace, collectionPlace, childPath } from './collection/collection-place.js';
export {
    collectionParentSchema,
    collectionPathSchema,
} from './collection/collection-path-schema.js';
export { collectionsFileSchema } from './collection/collections-file-schema.js';
export { collectionItemFields } from './collection/collection-item-fields.js';
export {
    collectionItemMark,
    effectiveItemMark,
    itemFileMark,
} from './collection/collection-item-mark.js';
export { collectionItemExamples } from './collection/collection-item-examples.js';
export {
    collectionItemEnvelopeSchema,
    type CollectionItemFields,
} from './collection/collection-item-envelope-schema.js';
export type { CollectionItem } from './collection/collection-item.js';
export type {
    CollectionFolderNode,
    CollectionItemExample,
    CollectionItemNode,
    CollectionNode,
    CollectionSetNode,
} from './collection/collection-node.js';
export { collectionNodeSchema } from './collection/collection-node-schema.js';
export type { CollectionsFile } from './collection/collections-file.js';
export type { FolderChainLevel, FolderChainSettings } from './collection/folder-chain-level.js';
export { folderChainLevelSchema } from './collection/folder-chain-level-schema.js';
export { folderSettingsSchema } from './collection/folder-settings-schema.js';
export { itemParentOf } from './collection/item-parent.js';
export type { FolderSettings } from './collection/folder-settings.js';
export {
    type HeaderInheritance,
    type HeaderOverride,
    type InheritedHeader,
    inheritedHeaders,
} from './collection/inherited-headers.js';
export { parseFolderSettings } from './collection/parse-folder-settings.js';
export { itemOriginSchema } from './collection/item-origin-schema.js';
export { type ItemOrigin, type ItemOriginKind } from './collection/item-origin.js';
export { itemBodyProblem, type ItemKind } from './collection/item-bodies.js';
export { parseCollectionItem } from './collection/parse-collection-item.js';
export { parseCollectionsFile } from './collection/parse-collections-file.js';
export { reconciledOrder } from './collection/reconciled-order.js';

export { workspaceBundleSchema, type WorkspaceBundle } from './bundle/workspace-bundle-schema.js';
export {
    workspaceDocumentSchema,
    type WorkspaceDocumentInput,
} from './bundle/workspace-document-schema.js';
export { workspaceJsonSchema, workspaceJsonSchemaText } from './bundle/workspace-json-schema.js';

export { createConnection, type CreateConnectionInput } from './connection/create-connection.js';
export { connectionFieldsSchema, connectionSchema } from './connection/connection-schema.js';
export { connectionEnvironmentOf, connectionExtrasOf } from './connection/connection-extras.js';
export { parseConnection } from './connection/parse-connection.js';
export type { Connection } from './connection/connection.js';
export {
    CONNECTION_TRANSPORTS,
    DEFAULT_CONNECTION_TRANSPORT,
    type ConnectionTransport,
} from './connection/connection-transport.js';
export {
    connectionUrlSchema,
    URL_UNREADABLE,
    urlMatchesTransport,
} from './connection/connection-url-schema.js';
export { DEFAULT_SCHEME, SCHEME_RULE, writtenSchemesOf } from './connection/transport-schemes.js';
export { urlForTransport } from './connection/url-for-transport.js';
export { CONNECTION_MAXIMA } from './connection/connection-maxima.js';
export { connectionTransportSchema } from './connection/connection-transport-schema.js';
export {
    type ConnectionDefaults,
    FACTORY_CONNECTION_DEFAULTS,
    namespaceOf,
    resolvedGraphql,
    type ResolvedGraphql,
    resolvedHandshake,
    type ResolvedHandshake,
    resolvedKeepalive,
    type ResolvedKeepalive,
    resolvedRetry,
    type ResolvedRetry,
    resolvedSocketio,
    type ResolvedSocketio,
    resolvedSse,
    type ResolvedSse,
    resolvedWebsocket,
    type ResolvedWebsocket,
    type SocketioDefaults,
    type WebsocketDefaults,
} from './connection/connection-settings.js';
export {
    resolvedMqtt,
    resolvedStomp,
    type ResolvedMqtt,
    type ResolvedStomp,
} from './connection/broker-settings.js';
export { openFieldsOf, type OpenFields, openParamsOf } from './connection/open-fields.js';
export { openOptionsOf, type OpenSocketOptions } from './connection/open-options.js';
export {
    DEFAULT_GRAPHQL_OPTIONS,
    GRAPHQL_PROTOCOL_CHOICES,
    graphqlOptionsSchema,
    type GraphqlOptions,
    type GraphqlProtocolChoice,
} from './connection/graphql-options.js';
export {
    DEFAULT_HANDSHAKE_OPTIONS,
    handshakeOptionsSchema,
} from './connection/handshake-options.js';
export {
    DEFAULT_KEEPALIVE_OPTIONS,
    keepaliveOptionsSchema,
} from './connection/keepalive-options.js';
export { DEFAULT_RETRY_OPTIONS, retryOptionsSchema } from './connection/retry-options.js';
export {
    DEFAULT_SOCKETIO_OPTIONS,
    SOCKETIO_ENGINE_TRANSPORTS,
    SOCKETIO_VERSIONS,
    socketIoOptionsSchema,
    type SocketIoEngineTransport,
    type SocketIoVersion,
} from './connection/socketio-options.js';
export { sseOptionsSchema } from './connection/sse-options.js';
export {
    DEFAULT_MQTT_OPTIONS,
    MQTT_VERSIONS,
    mqttOptionsSchema,
    type MqttLastWill,
    type MqttOptions,
    type MqttVersionChoice,
} from './connection/mqtt-options.js';
export {
    DEFAULT_STOMP_OPTIONS,
    STOMP_VERSION_CHOICES,
    stompOptionsSchema,
    type StompOptions,
    type StompVersionChoice,
} from './connection/stomp-options.js';
export {
    SUBSCRIPTION_COLORS,
    subscriptionEntrySchema,
    type MqttSubscriptionEntry,
    STOMP_ACK_MODES,
    type StompAckChoice,
    type StompSubscriptionEntry,
    type SubscriptionColor,
    type SubscriptionEntry,
} from './connection/subscription-entry.js';
export {
    DEFAULT_WEBSOCKET_OPTIONS,
    SUBPROTOCOL_PATTERN,
    websocketOptionsSchema,
} from './connection/websocket-options.js';

export { assertDocName, DOC_EXTENSION, isDocName } from './doc/doc-name.js';
export {
    assertModelName,
    isModelName,
    MODEL_SUFFIX,
    modelFileName,
    modelNameOfFile,
} from './named-model/model-name.js';
export { MODELS_ORDER_FILE, parseModelFile, type ModelContent } from './named-model/model-file.js';
export { modelFileNameSchema, modelNameSchema } from './named-model/model-name-schema.js';
export { modelNodeSchema, type ModelNode } from './named-model/model-node.js';
export {
    assertResponseName,
    isResponseName,
    RESPONSE_SUFFIX,
    responseFileName,
    responseNameOfFile,
} from './named-response/response-name.js';
export { responseFileNameSchema } from './named-response/response-name-schema.js';
export { parseResponseFile, type ResponseContent } from './named-response/response-file.js';
export {
    answeredExamples,
    answerOf,
    asExample,
    namedResponses,
    responseRefOf,
    withResponseRefs,
    withSharedResponses,
} from './named-response/shared-entry.js';
export { docNameSchema } from './doc/doc-name-schema.js';
export { byDocTitle, docFileName, docTitle } from './doc/doc-title.js';
export { arrangedDocs, type ArrangedEntry } from './doc/arranged-docs.js';
export {
    docLevelSchema,
    DOCS_ORDER_FILE,
    parseDocLevel,
    type DocLevel,
} from './doc/doc-level-file.js';
export {
    docNodeSchema,
    docPlace,
    docsInTree,
    docsOfTree,
    type DocNode,
    type FiledDoc,
} from './doc/doc-node.js';

export { createEnvironment } from './environment/create-environment.js';
export { environmentSchema } from './environment/environment-schema.js';
export type { Environment } from './environment/environment.js';
export { parseEnvironment } from './environment/parse-environment.js';
export { markedSecretNames } from './environment/marked-secret-names.js';
export { variableNameSchema } from './environment/variable-name-schema.js';
export { variableSchema } from './environment/variable-schema.js';
export type { Variable } from './environment/variable.js';

export { entityNameSchema } from './fields/entity-name-schema.js';
export { slugSchema } from './fields/slug-schema.js';

export { FormatError } from './format/format-error.js';
export { FormatVersionError } from './format/format-version-error.js';
export {
    BUNDLE_FORMAT,
    PUBLISHED_CONTRACT_REVISIONS,
    WORKSPACE_CONTRACT_REVISION,
    WORKSPACE_SCHEMA_ID,
} from './bundle/bundle-format.js';
export { type Globals, globalsSchema, parseGlobals } from './globals/globals-schema.js';
export { REPO_FORMAT } from './repo/repo-format.js';

export { componentName } from './id/component-name.js';
export { fitsFileName } from './id/fits-file-name.js';
export { IdError } from './id/id-error.js';
export { assertSegment, segmentsOf } from './id/path-id.js';
export { MAX_SEGMENT_LENGTH } from './id/segment.js';
export { SEGMENT } from './id/segment-pattern.js';
export { freeName } from './id/free-name.js';
export { newId } from './id/new-id.js';
export { slugify } from './id/slugify.js';
export { withinBytes } from './id/within-bytes.js';

export { binaryBytesOf } from './message/binary-bytes.js';
export {
    BINARY_ENCODINGS,
    type BinaryEncoding,
    sentBinaryEncoding,
    storedBinaryEncoding,
} from './message/binary-encoding.js';
export { createMessageItem } from './message/create-message-item.js';
export {
    directionBody,
    directionOfBody,
    MESSAGE_DIRECTIONS,
    type MessageDirection,
} from './message/message-direction.js';
export { createSocketIoMessageItem } from './message/create-socketio-message-item.js';
export { keysLeftByRetype } from './message/keys-left-by-retype.js';
export { eventOfMessage, ownEventOf } from './message/event-of-message.js';
export { eventNameOf, isParsablePayload } from './message/inbound-frame.js';
export {
    INBOUND_ADDRESS,
    type InboundCandidate,
    inboundCandidates,
    type InboundKind,
    inboundAddressOf,
    judgeableFrame,
    judgedPayload,
} from './message/inbound-message.js';
export { messageItemBody } from './message/message-item-body.js';
export { messageItemSchema } from './message/message-item-schema.js';
export { MESSAGE_ITEM_KIND } from './message/message-item-kind.js';
export type { MessageItem } from './message/message-item.js';
export {
    MESSAGE_PAYLOAD_TYPES,
    parseMessagePayloadType,
    type MessagePayloadType,
} from './message/message-payload-type.js';
export { parseMessageItem } from './message/parse-message-item.js';
export { parseSocketIoMessageItem } from './message/parse-socketio-message-item.js';
export { socketIoMessageItemBody } from './message/socketio-message-item-body.js';
export {
    createMqttMessageItem,
    type CreateMqttMessageItemInput,
} from './message/create-mqtt-message-item.js';
export { mqttMessageItemBody } from './message/mqtt-message-item-body.js';
export { MQTT_MESSAGE_ITEM_KIND } from './message/mqtt-message-item-kind.js';
export {
    mqttMessageItemSchema,
    mqttMessagePropertiesSchema,
} from './message/mqtt-message-item-schema.js';
export type { MqttMessageItem, MqttMessageProperties } from './message/mqtt-message-item.js';
export { parseMqttMessageItem } from './message/parse-mqtt-message-item.js';
export {
    createStompMessageItem,
    type CreateStompMessageItemInput,
} from './message/create-stomp-message-item.js';
export { stompMessageItemBody } from './message/stomp-message-item-body.js';
export { STOMP_MESSAGE_ITEM_KIND } from './message/stomp-message-item-kind.js';
export { stompMessageItemSchema } from './message/stomp-message-item-schema.js';
export type { StompMessageItem } from './message/stomp-message-item.js';
export { parseStompMessageItem } from './message/parse-stomp-message-item.js';
export { stompDeliveryOf } from './message/stomp-delivery.js';
export {
    createGrpcMessageItem,
    type CreateGrpcMessageItemInput,
} from './message/create-grpc-message-item.js';
export { grpcMessageItemBody } from './message/grpc-message-item-body.js';
export { GRPC_MESSAGE_ITEM_KIND } from './message/grpc-message-item-kind.js';
export { grpcMessageItemSchema } from './message/grpc-message-item-schema.js';
export type { GrpcMessageItem } from './message/grpc-message-item.js';
export { parseGrpcMessageItem } from './message/parse-grpc-message-item.js';
export { grpcOptionsSchema, type GrpcOptions } from './connection/grpc-options.js';
export { resolvedGrpc, type ResolvedGrpc } from './connection/grpc-settings.js';
export { topicMatches } from './message/topic-matches.js';
export { socketIoMessageItemSchema } from './message/socketio-message-item-schema.js';
export { SOCKETIO_MESSAGE_ITEM_KIND } from './message/socketio-message-item-kind.js';
export type { SocketIoMessageItem } from './message/socketio-message-item.js';
export { createOperationItem } from './operation/create-operation-item.js';
export { operationItemBody } from './operation/operation-item-body.js';
export { OPERATION_ITEM_KIND } from './operation/operation-item-kind.js';
export { operationItemSchema } from './operation/operation-item-schema.js';
export type { OperationItem } from './operation/operation-item.js';
export { parseOperationItem } from './operation/parse-operation-item.js';

export { bodyFilePathSchema } from './request/body-file-path-schema.js';
export { createRequestItem } from './request/create-request-item.js';
export { createSendableItem } from './request/create-sendable-item.js';
export { requestItemBody } from './request/request-item-body.js';
export { REQUEST_ITEM_KIND } from './request/request-item-kind.js';
export { GRAPHQL_REQUEST_ITEM_KIND } from './request/graphql-request-item-kind.js';
export { GRPC_REQUEST_ITEM_KIND } from './request/grpc-request-item-kind.js';
export type { GrpcRequestItem } from './request/grpc-request-item.js';
export { grpcRequestItemSchema } from './request/grpc-request-item-schema.js';
export { parseGrpcRequestItem } from './request/parse-grpc-request-item.js';
export { grpcBlockSchema, type GrpcBlock } from './grpc/grpc-block.js';
export {
    grpcDefinitionEntrySchema,
    grpcDefinitionFileSchema,
    grpcDefinitionSchema,
    type GrpcDefinition,
    type GrpcDefinitionEntry,
    type GrpcDefinitionFile,
    type GrpcProtoFile,
} from './grpc/grpc-definition.js';
export type { GraphqlRequestItem } from './request/graphql-request-item.js';
export { graphqlRequestItemSchema } from './request/graphql-request-item-schema.js';
export {
    sendableItemSchema,
    type SendableItem,
    type SendableKind,
    type SendableOf,
} from './request/sendable-item.js';
export { sendableItemBody } from './request/sendable-item-body.js';
export { parseSendableItem } from './request/parse-sendable-item.js';
export { parseGraphqlRequestItem } from './request/parse-graphql-request-item.js';
export {
    currentItemOf,
    droppedKeysOf,
    effectiveItemKind,
    sendableItemOf,
    type CurrentItem,
} from './request/legacy-graphql-body.js';
export type { SendableBody, SendableBodyOf } from './request/sendable-body.js';
export { httpSendOf, isSentOverHttp, parseHttpSend, type HttpSend } from './request/http-send.js';
export { GRAPHQL_MARK, GRPC_MARK, sendableItemMark } from './request/sendable-item-mark.js';

export { curlCommandFrom } from './request/curl-command.js';
export { grpcurlCommandFrom } from './request/grpcurl-command.js';
export {
    type CommandParse,
    commandParseSchema,
    type GrpcurlRequest,
} from './request/command-parse.js';
export { type CurlInvalidReason, type CurlNotice } from './request/curl-notice.js';
export {
    curlParseSchema,
    curlSettingsSchema,
    type CurlParse,
    type CurlRequest,
} from './request/curl-parse.js';
export {
    SNIPPET_TARGETS,
    snippetTargetSchema,
    snippetTargetsOf,
    type SnippetTarget,
} from './request/snippet-target.js';
export {
    MAX_RESPONSE_SIZE_MIB,
    requestExampleSchema,
    requestItemSchema,
    requestLineSchema,
    requestSettingsFieldsSchema,
    requestSettingsSchema,
} from './request/request-item-schema.js';
export type { RequestItem, SendableBase } from './request/request-item.js';
export { type LocalFile, localFileSchema } from './request/local-file.js';
export { withFileIds } from './request/with-file-ids.js';
export { writtenItemFields } from './request/written-item-fields.js';
export type { RequestBody, RequestBodyOf, RequestFormField } from './request/request-body.js';
export { bodyContentType } from './request/body-content-type.js';
export { bodyAccept, GRAPHQL_RESPONSE_ACCEPT } from './request/body-accept.js';
export { SEND_DEFAULT_HEADERS, withSendDefaults } from './request/send-default-headers.js';
export { REQUEST_BODY_TYPES, type RequestBodyType } from './request/request-body-type.js';
export { METHOD_PATTERN, STANDARD_METHODS } from './request/request-methods.js';
export {
    KEY_VALUE_TYPES,
    type KeyValueMeta,
    keyValueMetaSchema,
} from './request/request-line-meta.js';
export { parseRequestItem } from './request/parse-request-item.js';
export type {
    RequestExample,
    RequestExampleOverrides,
    ResponseExample,
} from './request/request-example.js';
export {
    EXAMPLE_OVERRIDE_KEYS,
    exampleOverrides,
    exampleRequest,
} from './request/example-request.js';
export {
    exampleKey,
    exampleKeys,
    examplesApart,
    uniqueExampleName,
    withExamplesApart,
} from './request/example-keys.js';
export { statusMatches } from './request/status-matches.js';
export { answeringExamples, type AnsweringExample } from './request/answering-examples.js';
export { competingExamples } from './request/competing-examples.js';
export { judgementRank, type Judgement } from './request/judgement-rank.js';
export { arrivedType, exampleType, isJsonType, typeAsked } from './request/answer-type.js';
export { typedRequestLines, type TextMemory } from './request/typed-request-lines.js';
export { unchangedEdges } from './request/unchanged-edges.js';
export type { RequestLine } from './request/request-line.js';
export {
    DEFAULT_REQUEST_SETTINGS,
    effectiveRequestSettings,
    HTTP_VERSIONS,
    TLS_VERSIONS,
} from './request/request-settings.js';
export type {
    HttpVersion,
    TlsVersion,
    RequestSettings,
    RequestSettingsOverrides,
} from './request/request-settings.js';

export {
    graphqlSchemaCacheSchema,
    type GraphqlSchemaCache,
} from './graphql/graphql-schema-cache.js';
export { graphqlBlockSchema, type GraphqlBlock } from './graphql/graphql-block.js';
export {
    savedGraphqlSchemaEntrySchema,
    savedGraphqlSchemaFileSchema,
    savedGraphqlSchemaSchema,
    type SavedGraphqlSchema,
    type SavedGraphqlSchemaEntry,
    type SavedGraphqlSchemaFile,
} from './saved-graphql-schema/saved-graphql-schema.js';
export { conflictRecordSchema, type ConflictRecord } from './conflict/conflict-record.js';
export { historyEntrySchema } from './history/history-entry-schema.js';
export type { HistoryEntry, HistoryGraphql, HistoryGrpc } from './history/history-entry.js';
export {
    historySummaryOf,
    stoppedByPerson,
    historySummarySchema,
    type HistorySummary,
} from './history/history-summary.js';

export {
    httpResponseSchema,
    responseCookieSchema,
    type HttpResponse,
    type ResponseCookie,
} from './response/http-response.js';
export { bodyTextOf } from './response/body-text.js';
export {
    type ResponseHeader,
    responseHeaderRowSchema,
    responseHeaderSchema,
} from './response/response-header.js';
export { withHeaderDetails } from './response/with-header-details.js';
export { isTransportHeader } from './response/transport-headers.js';
export { charsetOf, declaredAsUtf8, declaredTypeOf } from './response/declared-charset.js';
export { httpStatusSchema } from './response/http-status.js';
export { HTTP_STATUS_PHRASES } from './response/http-status-phrases.js';
export { type ResponseBody } from './response/response-body.js';

export { type FoldPlace, foldImportedScripts } from './script/fold-imported-scripts.js';
export { connectionScriptsSchema, requestScriptsSchema } from './script/own-scripts-schema.js';
export {
    CONNECTION_SCRIPT_EVENTS,
    type ConnectionScriptEvent,
    type ConnectionScripts,
    hasOwnScripts,
    ownScriptsOrNothing,
    REQUEST_SCRIPT_EVENTS,
    type RequestScriptEvent,
    type RequestScripts,
    SCRIPT_EVENTS,
    SCRIPT_LEVELS,
    type ScriptEntry,
    type ScriptLevel,
} from './script/own-scripts.js';
export {
    chainLogSchema,
    scriptErrorSchema,
    scriptLogSchema,
    scriptNotice,
    scriptNoticeSchema,
    scriptTestSchema,
    skippedScriptSchema,
    type ChainLog,
    type ScriptError,
    type ScriptLog,
    type ScriptNotice,
    type ScriptTest,
    type SkippedScript,
} from './script/script-output.js';

export {
    acceptsPreferenceValue,
    type ChoicePreference,
    type FontPreference,
    type PreferenceDefinition,
} from './preference/preference-definition.js';
export {
    INTERFACE_LANGUAGES,
    textDirectionOf,
    type InterfaceLanguage,
    type LanguageDirection,
} from './preference/interface-languages.js';
export { interfaceLanguageOf } from './preference/interface-language-of.js';
export { PREFERENCE_DEFINITIONS } from './preference/preference-definitions.js';
export { EDITOR_THEME_PREFERENCES } from './preference/editor-theme-preferences.js';
export { LIMIT_PREFERENCES } from './preference/limit-preferences.js';
export { KIB_BYTES, MIB_BYTES, sizeNameOf } from './preference/size-name.js';
export { THEME_IDS, type ThemeId } from './preference/theme-id.js';
export {
    resolvePreferenceValues,
    type PreferenceKey,
    type PreferenceValues,
    type ResolvedPreferenceValues,
} from './preference/preference-values.js';

export { createLocalOrigin, createOrigin } from './origin/create-origin.js';
export { LOCAL_ORIGIN_ID, type Origin, type OriginKind } from './origin/origin.js';
export { originHostOf, type OriginHost } from './origin/origin-host.js';
export { originSchema } from './origin/origin-schema.js';
export {
    ORIGIN_SYNC_STATES,
    originSyncStateSchema,
    type OriginSyncState,
    type OriginSyncStateName,
} from './origin/origin-sync-state.js';
export { OriginUrlError } from './origin/origin-url-error.js';
export { isOriginUrl, splitOriginUrl } from './origin/origin-url.js';

export { originSegment } from './resource/origin-segment.js';
export { formatResourceUri } from './resource/format-resource-uri.js';
export { parseResourceUri } from './resource/parse-resource-uri.js';
export { resourceUriSchema } from './resource/resource-uri-schema.js';
export { RESOURCE_URI_SCHEME } from './resource/resource-uri-syntax.js';
export type { ResourceUri, ResourceUriParts } from './resource/resource-uri.js';
export type { ResourceKind } from './resource/resource-uri-syntax.js';

export { changedEntitySchema, type ChangedEntity } from './repo/changed-entity.js';
export { createRepo } from './repo/create-repo.js';
export { parseRepo } from './repo/parse-repo.js';
export { repoSchema } from './repo/repo-schema.js';
export type { Repo } from './repo/repo.js';

export { createWorkspace, type CreateWorkspaceInput } from './workspace/create-workspace.js';
export { parseWorkspace } from './workspace/parse-workspace.js';
export { workspaceSchema } from './workspace/workspace-schema.js';
export { plainVariableSchema, type PlainVariable } from './environment/plain-variable-schema.js';
export {
    type BaseOf,
    spreadIntoEnvironments,
    type SpreadVariables,
} from './environment/spread-into-environments.js';
export { byName } from './fields/by-name.js';
export { effectiveEnvironment } from './workspace/effective-environment.js';
export type { Workspace } from './workspace/workspace.js';
export { WORKSPACE_KINDS, type WorkspaceKind } from './workspace/workspace-kinds.js';

export { decodedEscapes, literalEscapes } from './escape/percent-escapes.js';

export {
    encodeQueryName,
    encodeQueryPairTemplate,
    encodeQueryValue,
    literalQueryText,
    readQueryText,
    sentPairTemplateOf,
    typedUrlText,
    isSentQueryRow,
    queryValueOf,
} from './query/query-text.js';

export { isEscaped } from './resolution/is-escaped.js';
export { scanTemplate, type TemplateSegment } from './resolution/scan-template.js';
