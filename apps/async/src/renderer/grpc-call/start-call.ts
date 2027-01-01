import { shortNameOf, grpcMethodIn } from '@mandor/grpc-editor';
import type { GrpcMethodView, Result, Empty } from '@mandor/ipc';
import { settlePendingWrites } from '@mandor/shell';

import { asyncBridge } from '../app/async-bridge.js';
import { reportFailure } from '../features/connections/lib/report-failure.js';
import { liveOperationsStore } from '../operation-composer/live-operations-store.js';
import type { ComposedCall } from './composed-call.js';

/** Which methods take messages after they start: the others are sent whole with their start. */
const TAKES_MORE: Readonly<Record<GrpcMethodView['kind'], boolean>> = {
    unary: false,
    server: false,
    client: true,
    bidi: true,
};

type Call = ComposedCall & { connectionId: string; callId: string; workspaceId: string };

/** Asks main for the call, with its message only when the method takes no other. */
async function ask(call: Call): Promise<Result<Empty>> {
    const { connectionId, callId, workspaceId, method, message, origin, itemPath } = call;
    const definition = call.definition === undefined ? {} : { definition: call.definition };

    // Main reads the variables from disk: what was typed a moment ago has to reach it first.
    await settlePendingWrites();

    const read = await asyncBridge.ws.grpcContract({ connectionId, workspaceId, ...definition });

    if (!read.ok) {
        return read;
    }

    const kind = grpcMethodIn(read.value, method)?.kind ?? 'unary';
    const takesMore = TAKES_MORE[kind];

    liveOperationsStore.getState().update(connectionId, callId, { sending: takesMore });

    return asyncBridge.ws.callStart({
        connectionId,
        callId,
        workspaceId,
        method,
        origin,
        itemPath,
        ...definition,
        ...(takesMore ? {} : { message }),
    });
}

/**
 * Starts a call and keeps it on the list of the live ones before the server can answer, so even
 * its first frame is named. A refusal takes it back off and is told on the connection; one that
 * was cancelled before it left says nothing, as the person asked for that.
 */
export async function startCall(
    connectionId: string,
    workspaceId: string,
    composed: ComposedCall,
): Promise<void> {
    const { method, origin } = composed;

    if (method === '') {
        reportFailure(connectionId, { code: 'grpc-method' });

        return;
    }

    const callId = crypto.randomUUID();
    const name = origin ?? shortNameOf(method, method);

    liveOperationsStore.getState().begin(connectionId, {
        name,
        operationId: callId,
        startedAt: Date.now(),
        call: { method, sending: true, waiting: false },
    });

    const result = await ask({ ...composed, connectionId, callId, workspaceId });

    if (result.ok) {
        return;
    }

    liveOperationsStore.getState().end(connectionId, callId);

    if (result.error.code !== 'grpc-call-ended') {
        reportFailure(connectionId, result.error);
    }
}
