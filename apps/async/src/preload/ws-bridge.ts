import type { BridgeKit } from '@mandor/host/bridge-kit';
import {
    CHANNELS,
    emptyResultSchema,
    graphqlIntrospectResultSchema,
    graphqlSchemaReadResultSchema,
    grpcContractResultSchema,
    type WsArea,
    wsAcknowledgementResultSchema,
    wsActivityPushSchema,
    wsScriptNoteSchema,
    wsStatePushSchema,
} from '@mandor/ipc';

/**
 * The open socket of a connection: open, send, close, for a GraphQL one its operations and
 * schema, and for a gRPC one its contract and calls. State and activity arrive as pushes, validated at this edge; a push that does not parse
 * is a bug in main, louder thrown.
 */
export function createWsBridge({ call, subscribe }: BridgeKit): WsArea {
    return {
        open: (input) => call(CHANNELS.wsOpen, emptyResultSchema, input),
        send: (input) => call(CHANNELS.wsSend, emptyResultSchema, input),
        close: (input) => call(CHANNELS.wsClose, emptyResultSchema, input),
        retryNow: (input) => call(CHANNELS.wsRetryNow, emptyResultSchema, input),
        checkLines: () => call(CHANNELS.wsCheckLines, emptyResultSchema, {}),
        configureActivity: (input) => call(CHANNELS.wsActivityConfigure, emptyResultSchema, input),
        operationStart: (input) => call(CHANNELS.wsOperationStart, emptyResultSchema, input),
        operationStop: (input) => call(CHANNELS.wsOperationStop, emptyResultSchema, input),
        subscribe: (input) => call(CHANNELS.wsSubscribe, emptyResultSchema, input),
        unsubscribe: (input) => call(CHANNELS.wsUnsubscribe, emptyResultSchema, input),
        acknowledge: (input) => call(CHANNELS.wsAcknowledge, wsAcknowledgementResultSchema, input),
        readGraphqlSchema: (input) =>
            call(CHANNELS.wsGraphqlSchemaRead, graphqlSchemaReadResultSchema, input),
        introspectGraphqlSchema: (input) =>
            call(CHANNELS.wsGraphqlIntrospect, graphqlIntrospectResultSchema, input),
        grpcContract: (input) => call(CHANNELS.wsGrpcContract, grpcContractResultSchema, input),
        callStart: (input) => call(CHANNELS.wsCallStart, emptyResultSchema, input),
        callSend: (input) => call(CHANNELS.wsCallSend, emptyResultSchema, input),
        callEnd: (input) => call(CHANNELS.wsCallEnd, emptyResultSchema, input),
        callCancel: (input) => call(CHANNELS.wsCallCancel, emptyResultSchema, input),
        onState: (handler) =>
            subscribe(CHANNELS.wsState, (push) => {
                handler(wsStatePushSchema.parse(push));
            }),
        onActivity: (handler) =>
            subscribe(CHANNELS.wsActivity, (push) => {
                handler(wsActivityPushSchema.parse(push));
            }),
        onScriptNote: (handler) =>
            subscribe(CHANNELS.wsScriptNote, (note) => {
                handler(wsScriptNoteSchema.parse(note));
            }),
    };
}
