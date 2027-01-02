import type { Unsubscribe } from '../bridge/core-bridge.js';
import type { GraphqlSchemaKept } from '../graphql/graphql-schema-kept.js';
import type { GrpcContractSummary } from '../grpc/grpc-contract-summary.js';
import type { Empty, Result } from '../result/result.js';
import type { WsActivityConfigureRequest } from './ws-activity-configure.js';
import type { WsAcknowledgeRequest, WsAcknowledgement } from './ws-acknowledge.js';
import type { WsActivityPush } from './ws-activity.js';
import type { WsCloseRequest } from './ws-close.js';
import type { WsGraphqlSchemaRequest } from './ws-graphql-schema.js';
import type {
    WsCallRequest,
    WsCallSendRequest,
    WsCallStartRequest,
    WsGrpcContractRequest,
} from './ws-grpc-call.js';
import type { WsOpenRequest } from './ws-open.js';
import type { WsOperationStartRequest } from './ws-operation-start.js';
import type { WsOperationStopRequest } from './ws-operation-stop.js';
import type { WsRetryNowRequest } from './ws-retry-now.js';
import type { WsScriptNote } from './ws-script-note.js';
import type { WsSendRequest } from './ws-send.js';
import type { WsStatePush } from './ws-state.js';
import type { WsSubscribeRequest, WsUnsubscribeRequest } from './ws-subscription.js';

/**
 * The sockets of one window: open, send, close and retry, and what main pushes as each one
 * lives. Only Async serves it, so it sits beside its channels and not in the core.
 */
export type WsArea = {
    /** Hands over the weight of activity the person chose to keep of each connection. */
    configureActivity: (input: WsActivityConfigureRequest) => Promise<Result<Empty>>;
    open: (input: WsOpenRequest) => Promise<Result<Empty>>;
    send: (input: WsSendRequest) => Promise<Result<Empty>>;
    close: (input: WsCloseRequest) => Promise<Result<Empty>>;
    retryNow: (input: WsRetryNowRequest) => Promise<Result<Empty>>;
    /** Checks the open connections at once and dials the ones waiting for their next try. */
    checkLines: () => Promise<Result<Empty>>;
    /** Starts a GraphQL operation on the open socket of a connection. */
    operationStart: (input: WsOperationStartRequest) => Promise<Result<Empty>>;
    /** Ends it: the server stops sending its frames. */
    operationStop: (input: WsOperationStopRequest) => Promise<Result<Empty>>;
    /** Asks the broker of an open connection to deliver a filter. */
    subscribe: (input: WsSubscribeRequest) => Promise<Result<Empty>>;
    unsubscribe: (input: WsUnsubscribeRequest) => Promise<Result<Empty>>;
    /** Takes, or turns down, a message a STOMP subscription waits an answer for. */
    acknowledge: (input: WsAcknowledgeRequest) => Promise<Result<WsAcknowledgement>>;
    /** The services and methods a gRPC connection can call. */
    grpcContract: (input: WsGrpcContractRequest) => Promise<Result<GrpcContractSummary>>;
    /** Starts a call of a method; several live at once on one connection. */
    callStart: (input: WsCallStartRequest) => Promise<Result<Empty>>;
    /** Sends one more message on a live call. */
    callSend: (input: WsCallSendRequest) => Promise<Result<Empty>>;
    /** Says this side sends no more: the server still answers. */
    callEnd: (input: WsCallRequest) => Promise<Result<Empty>>;
    callCancel: (input: WsCallRequest) => Promise<Result<Empty>>;
    /** The schema kept for what the connection dials, or `null` when none was ever fetched. */
    readGraphqlSchema: (input: WsGraphqlSchemaRequest) => Promise<Result<GraphqlSchemaKept | null>>;
    /** Asks the open socket for its schema, keeps the answer and returns it. */
    introspectGraphqlSchema: (input: WsGraphqlSchemaRequest) => Promise<Result<GraphqlSchemaKept>>;
    onState: (handler: (push: WsStatePush) => void) => Unsubscribe;
    onActivity: (handler: (push: WsActivityPush) => void) => Unsubscribe;
    /** What the scripts of a connection said, as main pushes it. */
    onScriptNote: (handler: (note: WsScriptNote) => void) => Unsubscribe;
};
