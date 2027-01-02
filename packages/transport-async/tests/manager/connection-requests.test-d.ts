import { describe, expectTypeOf, it } from 'vitest';

import type { MessageDelivery } from '../../src/client/message-delivery.js';
import type {
    AcknowledgeRequest,
    CloseConnectionRequest,
    OpenConnectionRequest,
    RetryNowConnectionRequest,
    SendConnectionRequest,
    SubscribeRequest,
    TransactionRequest,
    UnsubscribeRequest,
} from '../../src/manager/connection-requests.js';
import type { MqttSettings } from '../../src/mqtt/mqtt-settings.js';
import type { TransactionStep } from '../../src/stomp/stomp-operations.js';
import type { SocketTransport } from '../../src/url/assert-socket-url.js';

describe('the requests the connection manager accepts', () => {
    it('holds seven transports, and only those', () => {
        expectTypeOf<SocketTransport>().toEqualTypeOf<
            'websocket' | 'socketio' | 'graphql' | 'sse' | 'mqtt' | 'stomp' | 'grpc'
        >();
    });

    it('lets an mqtt opening carry its settings and an emission say how it is delivered', () => {
        expectTypeOf<OpenConnectionRequest['mqtt']>().toEqualTypeOf<MqttSettings | undefined>();
        expectTypeOf<SendConnectionRequest['delivery']>().toEqualTypeOf<
            MessageDelivery | undefined
        >();
    });

    it('names the connection and the destination of a subscription', () => {
        expectTypeOf<SubscribeRequest>().toExtend<{ connectionId: string; destination: string }>();
        expectTypeOf<UnsubscribeRequest>().toEqualTypeOf<{
            connectionId: string;
            destination: string;
        }>();
    });

    it('needs an id, a transport and an address to open a connection', () => {
        expectTypeOf<OpenConnectionRequest['connectionId']>().toEqualTypeOf<string>();
        expectTypeOf<OpenConnectionRequest['transport']>().toEqualTypeOf<SocketTransport>();
        expectTypeOf<OpenConnectionRequest['url']>().toEqualTypeOf<string>();
    });

    it('lets the rest of an opening be absent', () => {
        expectTypeOf<OpenConnectionRequest['namespace']>().toEqualTypeOf<string | undefined>();
        expectTypeOf<OpenConnectionRequest['verifyCertificate']>().toEqualTypeOf<
            boolean | undefined
        >();
    });

    it('lets a graphql opening say how it speaks and greets', () => {
        expectTypeOf<OpenConnectionRequest['graphqlProtocol']>().toEqualTypeOf<
            'auto' | 'graphql-transport-ws' | 'graphql-ws' | undefined
        >();
        expectTypeOf<OpenConnectionRequest['connectionParams']>().toEqualTypeOf<
            Record<string, unknown> | undefined
        >();
        expectTypeOf<OpenConnectionRequest['ackTimeoutMs']>().toEqualTypeOf<number | undefined>();
    });

    it('needs an id and the resolved frame to send, and lets an answer be awaited', () => {
        expectTypeOf<SendConnectionRequest['connectionId']>().toEqualTypeOf<string>();
        expectTypeOf<SendConnectionRequest['data']>().toEqualTypeOf<string | Uint8Array>();
        expectTypeOf<SendConnectionRequest['expectAck']>().toEqualTypeOf<
            { timeoutMs: number } | undefined
        >();
    });

    it('names only the connection to close it or to retry it now', () => {
        expectTypeOf<CloseConnectionRequest>().toEqualTypeOf<{ connectionId: string }>();
        expectTypeOf<RetryNowConnectionRequest>().toEqualTypeOf<{ connectionId: string }>();
    });

    it('needs only the message id to answer it, and knows three steps of a transaction', () => {
        expectTypeOf<{
            connectionId: string;
            messageId: string;
        }>().toExtend<AcknowledgeRequest>();
        expectTypeOf<TransactionStep['action']>().toEqualTypeOf<'begin' | 'commit' | 'abort'>();
        expectTypeOf<TransactionRequest>().toExtend<TransactionStep & { connectionId: string }>();
    });
});
