// A manager holding one gRPC connection, and what its calls put on the timeline.
import type { UntypedServiceImplementation } from '@grpc/grpc-js';
import { afterEach } from 'vitest';

import { ECHO, echoMethod, type EchoName } from '../../../grpc/tests/support/echo-contract.js';
import { ECHOING } from '../../../grpc/tests/support/echo-handlers.js';
import { startEchoServer } from '../../../grpc/tests/support/echo-server.js';
import { started } from '../../../grpc/tests/support/started.js';
import type { ActivityRecord } from '../../src/index.js';
import type { StartCallRequest } from '../../src/manager/call-requests.js';
import type { OpenConnectionRequest } from '../../src/manager/connection-requests.js';

import { watchManager } from './manager-watch.js';

export const ID = 'service';
const closers: (() => void)[] = [];

afterEach(() => {
    closers.splice(0).forEach((close) => {
        close();
    });
});

export async function managed(
    url: string,
    how: Partial<OpenConnectionRequest> = {},
    maxAttempts = 3,
) {
    const reconnect = { baseMs: 5, ceilingMs: 5, maxAttempts, spread: 0 };
    const watched = watchManager({ reconnect });

    closers.push(() => {
        watched.manager.disposeAll();
    });
    await watched.manager.open({ connectionId: ID, transport: 'grpc', url, ...how });

    return watched;
}

export async function echoing(
    handlers: UntypedServiceImplementation = ECHOING,
    settings: Record<string, number> = {},
) {
    return started(startEchoServer(handlers, { settings }));
}

export function call(name: EchoName, callId = 'one', message?: string): StartCallRequest {
    return {
        connectionId: ID,
        callId,
        contract: ECHO,
        method: echoMethod(name),
        message,
        origin: 'saved',
    };
}

/** A manager that holds no connection, let go with the rest. */
export function unheld() {
    const watched = watchManager();

    closers.push(() => {
        watched.manager.disposeAll();
    });

    return watched;
}

/** What each record says, metadata aside: its frame, and which way a message went. */
export function told(records: readonly ActivityRecord[], callId = 'one'): string[] {
    return records
        .filter(({ grpc }) => grpc?.callId === callId && grpc.frame !== 'metadata')
        .map(({ direction, grpc }) =>
            grpc?.frame === 'message' ? `message ${direction}` : String(grpc?.frame),
        );
}
