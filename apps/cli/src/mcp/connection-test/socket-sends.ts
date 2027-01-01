import { randomUUID } from 'node:crypto';

import {
    calledModels,
    type OpenedSocket,
    resolveWsSend,
    textContract,
    type WithheldCauses,
} from '@mandor/runner';
import { resolveWsOperation } from '@mandor/runner/ws-operation';
import {
    type GraphqlBlock,
    type MessagePayloadType,
    resolvedSocketio,
    sentBinaryEncoding,
} from '@mandor/schema';
import { wireJson } from '@mandor/validate';

import type { Target } from './connection-target.js';
import { type GrpcCalls, preparedGrpcMessage } from './grpc-sends.js';
import type { PlannedSend, SavedFrame } from './planned-sends.js';
import type { Cut } from './socket-opening.js';
import { unlessAborted } from './unless-aborted.js';
import type { WatchedSocket } from './watched-socket.js';

/** One saved item as it went: whether what left meets its schema, or why it did not leave. */
export type SentView = {
    id: string;
    name: string;
    contract?: Awaited<ReturnType<typeof textContract>>;
    error?: string;
    /** The secrets the item went without: the report says them once, for the whole test. */
    withheld?: string[] | undefined;
    withheldCauses?: WithheldCauses | undefined;
};

/** The open socket a send goes through. */
export type Through = {
    target: Target;
    socket: WatchedSocket;
    entry: OpenedSocket;
    calls: GrpcCalls;
};

/** A JSON payload leaves without its comments, as the app sends it; any other as written. */
const WIRE_OF: Record<MessagePayloadType, (text: string) => string> = {
    json: wireJson,
    text: (text) => text,
    binary: (text) => text,
};

type Outcome = Pick<SentView, 'contract' | 'withheld' | 'withheldCauses'>;

/** An item resolved: calling it is what sends it. */
type Prepared = () => Promise<Outcome>;

const NOT_SENT: Record<Cut, string> = {
    timeout: 'Not sent: the test ran out of time.',
    cancelled: 'Not sent: the test was cancelled.',
};

/** Where a frame goes and what it asks back, of the transports that say either. */
function addressOf({ event, delivery, expectAck }: SavedFrame, connection: Target['connection']) {
    return {
        ...(event === undefined ? {} : { event }),
        ...(delivery === undefined ? {} : { delivery }),
        ...(expectAck === true
            ? { expectAck: { timeoutMs: resolvedSocketio(connection).ackTimeoutMs } }
            : {}),
    };
}

async function preparedFrame(
    { target, socket, entry }: Through,
    { name, path }: PlannedSend,
    frame: SavedFrame,
): Promise<Prepared> {
    const { place, open, connection, scripts } = target;
    const json = frame.payloadType === 'json';
    const schema = json && frame.schema.trim() !== '' ? frame.schema : undefined;
    const binary = sentBinaryEncoding(frame.payloadType, frame.binaryEncoding);
    const request = await resolveWsSend(
        place,
        {
            connectionId: open.connectionId,
            workspaceId: open.workspaceId,
            template: WIRE_OF[frame.payloadType](frame.payload),
            origin: name,
            itemPath: path,
            ...(json ? { asJson: true } : {}),
            ...(binary === undefined ? {} : { binary }),
            ...(schema === undefined ? {} : { schema }),
            ...addressOf(frame, connection),
        },
        entry,
        scripts.scriptVariables,
    );

    return async () => {
        await socket.manager.send(request);

        const { withheld, withheldCauses, data } = request;

        // Only a JSON payload has a schema, and it travels as text.
        if (schema === undefined || typeof data !== 'string') {
            return { withheld, withheldCauses };
        }

        const models = await calledModels(place.root, open.workspaceId, [schema]);

        return { withheld, withheldCauses, contract: await textContract(schema, data, models) };
    };
}

async function preparedOperation(
    { target, socket, entry }: Through,
    { name, path }: PlannedSend,
    block: GraphqlBlock,
): Promise<Prepared> {
    const { place, open, scripts } = target;
    const request = await resolveWsOperation(
        place,
        {
            connectionId: open.connectionId,
            workspaceId: open.workspaceId,
            operationId: randomUUID(),
            block,
            itemPath: path,
            origin: name,
        },
        entry,
        scripts.scriptVariables,
    );

    return async () => {
        await socket.manager.startOperation(request);

        // One that does not resume is a query or a mutation.
        if (!request.resume) {
            socket.owes(request.operationId);
        }

        return { withheld: request.withheld, withheldCauses: request.withheldCauses };
    };
}

/** Each item goes the way of what it holds. */
async function preparedOf(through: Through, planned: PlannedSend): Promise<Prepared> {
    if ('frame' in planned) {
        return preparedFrame(through, planned, planned.frame);
    }

    if ('operation' in planned) {
        return preparedOperation(through, planned, planned.operation);
    }

    return preparedGrpcMessage(through, planned, planned.call);
}

/**
 * Sends one item, unless `signal` aborts first. Resolving it may wait on a server, for a token or
 * for its methods: the time of the test cuts that wait, and what was cut never leaves.
 */
export async function sendPlanned(
    through: Through,
    planned: PlannedSend,
    signal: AbortSignal,
): Promise<SentView & { cut?: true }> {
    const { id, name } = planned;

    try {
        const send = signal.aborted
            ? undefined
            : await unlessAborted(preparedOf(through, planned), signal);

        if (send === undefined) {
            return { id, name, error: NOT_SENT[signal.reason as Cut], cut: true };
        }

        return { id, name, ...(await send()) };
    } catch (error) {
        return { id, name, error: error instanceof Error ? error.message : String(error) };
    }
}
