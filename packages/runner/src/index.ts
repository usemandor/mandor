// The only barrel in the package. It states the public API and nothing else: inside the
// package every module imports the file that defines the symbol.

/// The session: the secrets this process learned, and the hiding every edge does before it writes.
export {
    forgetSessionSecrets,
    rememberSessionSecrets,
    sessionSecrets,
} from './secret/session-secrets.js';
export { hiddenBody } from './secret/hidden-body.js';
export {
    answerRedactor,
    redactAnswer,
    redactMessage,
    redactedDocument,
    redactedText,
} from './secret/redact-message.js';

/// The scripts: the chain of a send, the workers it runs on and what the scripts set.
export { approvalKey, trustKey, type ApprovalSubject } from './script/approval-key.js';
export type { ChainEntry, ChainPlace, ScriptApprovals } from './script/chain-entries.js';
export { chainFailure } from './script/chain-failure.js';
export type { ChainLogger, ChainResult } from './script/chain-output.js';
export { runChain, type ChainDeps, type ChainRun, type ChainSnapshot } from './script/run-chain.js';
export type { ScriptOutcome, ScriptSender } from './script/run-on-worker.js';
export {
    scriptAreaPrefix,
    scriptPlaceKey,
    type ScriptVariablesPlace,
} from './script/script-place-key.js';
export {
    createScriptVariables,
    scriptVariablesHolding,
    type ScriptVariableSet,
    type ScriptVariables,
} from './script/script-variables.js';
export { scriptPlaceOf } from './script/script-place.js';
export { workspaceScriptPreviews } from './script/script-previews.js';
export { chainSenderOf } from './script/chain-sender.js';
export { variableSnapshot } from './script/variable-snapshot.js';
export {
    newScriptSlots,
    startScriptWorker,
    type ScriptChain,
    type ScriptChainOptions,
    type ScriptSlotsOptions,
} from './script/start-script-worker.js';

/// The environment: what a template resolves against, the kept values asked by their key.
export { environmentSecretKey, type SecretPlace } from './environment/environment-secret-key.js';
export {
    environmentScope,
    type EnvironmentPlace,
    type EnvironmentScope,
    rulingEnvironmentId,
    variableScopeOf,
} from './environment/environment-scope.js';
export type { ReadSecretValue } from './environment/read-secret-value.js';

/// The network: how a url reaches the network of the machine, and the request sent through it.
export { fetchThrough } from './network/fetch-through.js';
export { NetworkFileError } from './network/network-file-error.js';
export {
    type DialNetwork,
    type DialTls,
    networkFor,
    type NetworkFor,
} from './network/network-for.js';
export { UnsupportedProxyError } from './network/unsupported-proxy-error.js';

/// The auth: the parts a send applies, and the OAuth2 token it asks for and keeps.
export { AuthTokenError } from './auth/auth-token-error.js';
export {
    authorizationServerOf,
    endpointUrl,
    requestOptionsOf,
    type TokenFetch,
} from './auth/oauth/authorization-server-of.js';
export { askedFor } from './auth/oauth/asked-for.js';
export { clientAuthenticationOf, oauthClientOf } from './auth/oauth/client-authentication.js';
export { redirectAnswerOf } from './auth/oauth/provider-answer.js';
export { readTokenAnswer } from './auth/oauth/read-token-answer.js';
export { resolvedOAuth } from './auth/oauth/resolved-oauth.js';
export { storedTokenOf, type StoredToken } from './auth/oauth/stored-token.js';
export { tokenFailure } from './auth/oauth/token-failure.js';
export { tokenFor, type OAuthAccess, type SignIn } from './auth/oauth/token-for.js';
export { tokenKeyOfAuth } from './auth/oauth/token-key.js';
export { memoryTokenStore, type TokenStore } from './auth/oauth/token-store.js';
export { resolveAuth, type TokenSource } from './auth/resolve-auth.js';

/// The failures: a thrown error of a run, told as the code and the message a caller shows.
export { failureOfRun } from './failure/failure-of-run.js';

/// The cookies: the jar a send carries cookies from, and the port the transport calls on it.
export type { CookieJars, CookieSession, JarPlace } from './cookies/cookie-jars.js';
export { jarCookiePort } from './cookies/jar-cookie-port.js';
export { cookieEndOf } from './cookies/cookie-end-of.js';
export { sameSiteOf } from './cookies/same-site-of.js';
export { COOKIES_PER_DOMAIN, trimJar } from './cookies/trim-jar.js';

/// The history of sends: letting go of them, and of the bodies only they named.
export { deleteHistory, forgetWorkspaceHistory } from './history/delete-history.js';
export { historyElsewhere } from './history/history-elsewhere.js';

/// The send: a request item resolved, sent through the transport it is handed, and its answer.
export {
    bodyHold,
    type BodyHold,
    bodyRemoval,
    type BodyRemoval,
    removeUnheldBodies,
} from './request/body-holds.js';
export { diskBodySpill } from './request/disk-body-spill.js';
export { type DispatchContext, dispatchItem } from './request/dispatch-item.js';
export { failureOfSend, graphqlPayloadCode } from './request/failure-of-send.js';
export type { HttpSendRequest } from './request/http-send.js';
export { type ChannelContracts, createChannelContracts } from './grpc/channel-contracts.js';
export { grpcContractSummary } from './grpc/grpc-contract-summary.js';
export type { FoundContract } from './grpc/grpc-contract-of.js';
export { methodNamed } from './grpc/grpc-method-of.js';
export { GrpcSendError } from './grpc/grpc-send-error.js';
export { readGrpcContract } from './grpc/read-grpc-contract.js';

export type { FileSupply, GivenFiles } from './request/body-file-bytes.js';
export type { ResolvedBody, ResolvedBodyOf } from './request/request-templates.js';
export type { SendGuard } from './request/guarded-resolution.js';
export { questionGuard } from './request/question-guard.js';
export { resolvedRequestOf, resolveRequest } from './request/resolve-request.js';
export type { ResolvedRequest } from './request/resolved-request.js';
export { decodedBytes, encodingOf } from './request/response-of.js';
export type { LiveAnswer } from './request/live-answer.js';
export { textContract } from './request/schema-verdict.js';
export { callsModel, exampleMismatch } from './request/example-mismatch.js';
export type { ContractDifferences } from './request/contract-differences.js';
export { calledModels } from './named-model/called-models.js';
export { REGEX_FLAGS } from './request/regex-flags.js';
export { writtenLevelNames, writtenNames } from './request/written-names.js';
export {
    modelsCalledBy,
    type SchemaWarnings,
    writtenSchemaWarnings,
    type WrittenWarnings,
    writtenWarnings,
} from './request/written-warnings.js';
export { responsesInFlight } from './request/responses-in-flight.js';
export { type NamedSecret, namedSecretsOf } from './request/named-secrets.js';
export type { SendEvent, SendObserver, SentRequest } from './request/send-event.js';
export { sendItem, type SendItemDeps } from './request/send-item.js';
export type { SyncTransport } from './request/sync-transport.js';

/// The run: a collection, a folder or a request sent in order, and what came of each.
export {
    type CollectionRun,
    type CollectionRunEvent,
    collectionRunSchema,
    type CollectionRunStep,
    collectionRunStepSchema,
    type RequestAnswer,
} from './collection/collection-run.js';
export type { StepFailure } from './collection/step-verdict.js';
export {
    runCollection,
    type CollectionRunDeps,
    type CollectionRunInput,
} from './collection/run-collection.js';
export type { RequestRan } from './collection/run-request.js';
export { type ArrivedBody, type LooseSend, sendLoose } from './collection/send-loose.js';
export { keptBy, underTarget, type TagFilter } from './collection/run-targets.js';
export {
    type BeforeConnect,
    beforeConnectEntries,
    type ConnectionGuard,
    type ConnectionScriptDeps,
    scriptsBeforeConnect,
} from './socket/before-connect.js';
export {
    type ConnectionEvent,
    type EventNote,
    mergeNotes,
    noteOfChain,
} from './socket/event-note.js';
export { GraphqlConnectionParamsError } from './socket/graphql-connection-params-error.js';
export type { OpenedSocket } from './socket/opened-socket.js';
export {
    type AssertSocketUrl,
    type OpenGate,
    type ResolvedWsOpen,
    resolveWsOpen,
} from './socket/resolve-ws-open.js';
export type { SecretsOff } from './socket/handshake-causes.js';
export { PayloadUnreadableError } from './socket/payload-unreadable-error.js';
export { resolveWsCall } from './socket/resolve-ws-call.js';
export { resolveWsSend, type SentThrough } from './socket/resolve-ws-send.js';
export { resolveWsSubscription } from './socket/resolve-ws-subscription.js';
export type { WithheldCause, WithheldCauses } from './request/withheld-causes.js';
export {
    newScriptEvents,
    type ScriptEvents,
    type ScriptEventsDeps,
} from './socket/script-events.js';
export { networkFieldsOf } from './socket/socket-network.js';
export type {
    SocketOpenRequest,
    SocketSendRequest,
    SocketStartOperation,
    SocketSubscription,
} from './socket/socket-requests.js';
export { type SetByScripts, socketScope } from './socket/socket-scope.js';

/** The request as code: what a send of it would be, written and never sent. */
export { codeOfRequest } from './codegen/code-of-request.js';
export { waitingFilesOf } from './codegen/waiting-files.js';
