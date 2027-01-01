import { randomUUID } from 'node:crypto';

import type { Contract, MethodKind, MethodSummary } from '@mandor/grpc';
import {
    calledModels,
    type ChannelContracts,
    createChannelContracts,
    methodNamed,
    type OpenedSocket,
    resolveWsCall,
    textContract,
    type WithheldCauses,
} from '@mandor/runner';
import { OperationError } from '@mandor/transport-async';
import { wireJson } from '@mandor/validate';

import type { Target } from './connection-target.js';
import type { PlannedSend, SavedCall } from './planned-sends.js';
import type { WatchedSocket } from './watched-socket.js';

/** The methods that take several messages: they share one call, ended after the last one. */
const TAKES_MORE: Record<MethodKind, boolean> = {
    unary: false,
    server: false,
    client: true,
    bidi: true,
};

/**
 * The methods a server may end for good on seeing the sending end, with what it had yet to say
 * unsaid: their calls stay open while a `waitFor` listens.
 */
export const HELD_BY_A_WAIT: ReadonlySet<MethodKind> = new Set(['bidi']);

const NONE_HELD: ReadonlySet<MethodKind> = new Set();

/** The methods whose server may stay quiet for as long as it likes. */
const STREAMS_BACK: Record<MethodKind, boolean> = {
    unary: false,
    server: true,
    client: false,
    bidi: true,
};

type OpenCall = { callId: string; kind: MethodKind };

/** The calls of one test: the contracts read, and the calls that still take messages. */
export type GrpcCalls = { contracts: ChannelContracts; open: Map<string, OpenCall> };

type CallThrough = {
    target: Target;
    socket: WatchedSocket;
    entry: OpenedSocket;
    calls: GrpcCalls;
};

type CallOutcome = {
    contract?: Awaited<ReturnType<typeof textContract>>;
    withheld?: string[] | undefined;
    withheldCauses?: WithheldCauses | undefined;
};

type Written = {
    contract: Contract;
    method: MethodSummary;
    message: string;
    origin: string;
};

export function newGrpcCalls(): GrpcCalls {
    return { contracts: createChannelContracts(), open: new Map() };
}

async function contractFor({ target, socket, calls }: CallThrough): Promise<Contract> {
    const { place, open, connection } = target;
    const definition = connection.grpc?.definition;
    // A saved definition is read off the disk: only a server that is asked needs the channel.
    const channel =
        definition === undefined ? socket.manager.calls.channel(open.connectionId) : undefined;
    const where = { root: place.root, workspaceId: open.workspaceId, definition };
    const found = await calls.contracts.of(where, channel);

    return found.contract;
}

/** Writes on the open call of the method, or starts one. */
async function write({ target, socket, calls }: CallThrough, written: Written): Promise<void> {
    const { connectionId } = target.open;
    const { contract, method, message, origin } = written;
    const live = calls.open.get(method.path);

    if (live !== undefined) {
        await socket.manager.calls.send({ connectionId, callId: live.callId, message, origin });

        return;
    }

    const callId = randomUUID();

    await socket.manager.calls.start({
        connectionId,
        callId,
        contract,
        method,
        message,
        origin,
    });

    if (TAKES_MORE[method.kind]) {
        calls.open.set(method.path, { callId, kind: method.kind });
    }

    if (!STREAMS_BACK[method.kind]) {
        socket.owes(callId);
    }
}

/**
 * Resolves one saved message for the method it names, as the app does, and answers what sends it:
 * nothing of it leaves before that is called.
 */
export async function preparedGrpcMessage(
    through: CallThrough,
    { name, path }: PlannedSend,
    { method, payload, schema }: SavedCall,
): Promise<() => Promise<CallOutcome>> {
    const { place, open, scripts } = through.target;
    const contract = await contractFor(through);
    const named = methodNamed(contract, method);
    const { message, withheld, withheldCauses } = await resolveWsCall(
        place,
        { workspaceId: open.workspaceId, itemPath: path, message: wireJson(payload) },
        through.entry,
        scripts.scriptVariables,
    );

    return async () => {
        await write(through, { contract, method: named, message, origin: name });

        if (schema.trim() === '') {
            return { withheld, withheldCauses };
        }

        const models = await calledModels(place.root, open.workspaceId, [schema]);

        return { withheld, withheldCauses, contract: await textContract(schema, message, models) };
    };
}

async function endCall({ target, socket }: CallThrough, callId: string): Promise<void> {
    try {
        await socket.manager.calls.end({ connectionId: target.open.connectionId, callId });
    } catch (error) {
        if (!(error instanceof OperationError)) {
            throw error;
        }
    }
}

/**
 * Says nothing more is sent on the calls that were taking messages, but those of a kind `held`
 * names. One that already ended stays as it ended.
 */
export async function endGrpcCalls(through: CallThrough, held = NONE_HELD): Promise<void> {
    const due = [...through.calls.open].filter(([, { kind }]) => !held.has(kind));

    for (const [method, { callId }] of due) {
        through.calls.open.delete(method);
        await endCall(through, callId);
    }
}
