import {
    failure,
    graphqlCloseError,
    success,
    wsFailureCode,
    type Empty,
    type ErrorCode,
    type Result,
} from '@mandor/ipc';

import { failureOf } from '@mandor/host';
import { GraphqlPayloadError } from '@mandor/graphql';
import {
    AuthTokenError,
    GraphqlConnectionParamsError,
    graphqlPayloadCode,
    NetworkFileError,
    PayloadUnreadableError,
    UnsupportedProxyError,
} from '@mandor/runner';
import {
    MqttUnsendableError,
    type MqttUnsendableReason,
    OperationError,
    SocketOpenCancelledError,
    SocketIoReservedEventError,
    SocketOpenError,
    SocketUrlError,
    StompCommandError,
    SubscriptionError,
    type SubscriptionFailure,
    UnsendableValueError,
    type UnsendablePart,
} from '@mandor/transport-async';
import type { ConnectionTransport } from '@mandor/schema';

/** The failures with a code of their own: the interface says why, not just that. */
const SAID_BY_HOST = [AuthTokenError, NetworkFileError, UnsupportedProxyError];

/** What gives a failure its code when it is of a class it knows, and nothing when it is not. */
type CodeOf = (error: unknown) => ErrorCode | undefined;

/** A class of failure and the code each one thrown is told with: a fixed one, or its reason's. */
function ofClass<E extends Error>(
    error: abstract new (...args: never[]) => E,
    codeOf: (thrown: E) => ErrorCode,
): CodeOf {
    return (thrown) => (thrown instanceof error ? codeOf(thrown) : undefined);
}

/**
 * The code an operation that got no answer is told with, by why it got none. `stopped` and
 * `timeout` only come from the silent operations of the schema, which the interface words as the
 * socket not answering.
 */
const CODE_OF_OPERATION: Record<OperationError['reason'], ErrorCode> = {
    'connection-not-graphql': 'graphql-connection-not-graphql',
    'connection-lost': 'ws-connection-lost',
    rejected: 'graphql-operation-rejected',
    stopped: 'ws-send-failed',
    timeout: 'request-timeout',
};

/** An address that does not read is the person's to fix; a scheme the type does not take, to change. */
const CODE_OF_URL: Record<SocketUrlError['reason'], ErrorCode> = {
    unparsable: 'ws-url-invalid',
    scheme: 'ws-url-scheme',
};

/** A value of the connection that cannot be written, told by what it was written as. */
const CODE_OF_PART: Record<UnsendablePart, ErrorCode> = {
    header: 'ws-header-invalid',
    subprotocol: 'ws-subprotocol-invalid',
};

/** What MQTT, or this broker, does not take, told by which it is. */
const CODE_OF_MQTT: Record<MqttUnsendableReason, ErrorCode> = {
    'password-without-username': 'mqtt-password-without-username',
    'client-id-required': 'mqtt-client-id-required',
    keepalive: 'mqtt-keepalive',
    'will-topic': 'mqtt-will-topic',
    topic: 'mqtt-topic',
    qos: 'mqtt-qos',
    retain: 'mqtt-retain',
    'packet-size': 'mqtt-packet-size',
    'receive-maximum': 'mqtt-receive-maximum',
    'client-refused': 'mqtt-client-refused',
};

/** An answer to a message of STOMP that did not go through: who stopped it, if known. */
const CODE_OF_STOMP: Record<SubscriptionFailure, ErrorCode> = {
    refused: 'stomp-ack-failed',
    'connection-lost': 'ws-connection-lost',
    timeout: 'request-timeout',
    invalid: 'stomp-ack-unsent',
    unsupported: 'stomp-ack-unsent',
};

/**
 * What a socket refuses with a code of its own: parameters that are no object stop the open, an
 * address of a scheme the connection type does not take never reaches a socket, a payload that
 * cannot be built is told by what is wrong with it, and an operation the socket cannot carry is
 * told by why. A socket the person closed while it dialled was not refused by anyone: the window
 * reads that code as a choice, not as a fault.
 */
const CODE_OF_CLASS: readonly CodeOf[] = [
    ofClass(SocketOpenCancelledError, () => 'ws-open-cancelled'),
    ofClass(SocketUrlError, ({ reason }) => CODE_OF_URL[reason]),
    ofClass(PayloadUnreadableError, () => 'ws-payload-unreadable'),
    ofClass(GraphqlConnectionParamsError, () => 'graphql-connection-params-invalid'),
    ofClass(GraphqlPayloadError, graphqlPayloadCode),
    ofClass(OperationError, ({ reason }) => CODE_OF_OPERATION[reason]),
    ofClass(SocketIoReservedEventError, () => 'ws-event-reserved'),
    ofClass(UnsendableValueError, ({ part }) => CODE_OF_PART[part]),
    ofClass(MqttUnsendableError, ({ reason }) => CODE_OF_MQTT[reason]),
    ofClass(SubscriptionError, () => 'subscription-invalid'),
    ofClass(StompCommandError, ({ reason }) => CODE_OF_STOMP[reason]),
];

/** The code a failure of one of the classes above is told with, if it is one of them. */
function codeOfClass(error: unknown): ErrorCode | undefined {
    return CODE_OF_CLASS.map((codeOf) => codeOf(error)).find((code) => code !== undefined);
}

/**
 * What a socket that never opened is explained by: the code the server closed it with, when the
 * protocol gives that code a meaning — a GraphQL server refusing the `connection_init` — or else
 * the reason the attempt failed for, worded for the type of the connection that dialed.
 */
function openFailureCode(
    error: SocketOpenError,
    transport: ConnectionTransport | undefined,
): ErrorCode {
    const closed = error.closure === undefined ? undefined : graphqlCloseError(error.closure.code);

    return closed ?? wsFailureCode(error.reason, transport);
}

/** The classes whose failure names something the code alone cannot: which value, which name. */
const NAMING = [SocketIoReservedEventError, UnsendableValueError];

function namedBy(error: unknown): string | undefined {
    return NAMING.some((known) => error instanceof known)
        ? (error as { answer: string }).answer
        : undefined;
}

/**
 * The socket channels give nothing back, so only the refusal ever carries anything. Opening says
 * the type of the connection, which is what the words of some of its failures are about.
 */
export async function socketAttempt(
    code: ErrorCode,
    act: () => Promise<void>,
    transport?: ConnectionTransport,
): Promise<Result<Empty>> {
    try {
        await act();

        return success({});
    } catch (error) {
        const said = SAID_BY_HOST.some((known) => error instanceof known);

        // A socket that ended before it opened says why: the window words each reason apart.
        if (error instanceof SocketOpenError) {
            return failure(openFailureCode(error, transport), error.message, error.answer);
        }

        const coded = codeOfClass(error);

        if (coded !== undefined) {
            const message = error instanceof Error ? error.message : String(error);

            return failure(coded, message, namedBy(error));
        }

        return said ? failureOf(error) : failure(code, String(error));
    }
}
