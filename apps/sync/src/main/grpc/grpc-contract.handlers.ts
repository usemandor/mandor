import { ContractError, GrpcUrlError, MetadataError } from '@mandor/grpc';
import type { HandlerIpc } from '@mandor/host';
import {
    CHANNELS,
    type Err,
    failure,
    grpcContractRequestSchema,
    type GrpcContractRequest,
    type GrpcContractSummary,
    type Result,
    success,
} from '@mandor/ipc';
import {
    type DispatchContext,
    failureOfSend,
    grpcContractSummary,
    questionGuard,
    readGrpcContract,
    type ScriptVariables,
} from '@mandor/runner';
import { httpSendOf } from '@mandor/schema';

import { inOpenOrigin } from '../request/in-open-origin.js';
import type { SendDeps } from '../request/run-send.js';

type ContractDeps = SendDeps & { scriptVariables: Pick<ScriptVariables, 'values'> };

/** A `.proto` that does not read says where; the rest fails as a send of the request would. */
function failureOfReading(error: unknown, { sendReasonOf }: SendDeps['transport']): Err {
    if (error instanceof ContractError) {
        return failure('grpc-contract', error.message, error.message);
    }

    if (error instanceof GrpcUrlError || error instanceof MetadataError) {
        return failure('grpc-request-invalid', error.message, error.message);
    }

    return failureOfSend(error, sendReasonOf, { writes: false });
}

async function contractOf(
    deps: ContractDeps,
    place: DispatchContext['place'],
    input: GrpcContractRequest,
    signal: AbortSignal,
): Promise<Result<GrpcContractSummary>> {
    const asked = { ...input, request: httpSendOf(input.request) };
    const guard = await questionGuard(deps.scriptVariables, place, asked);
    const { networkFor, transport, oauth } = deps;
    const context = { place, networkFor, transport, oauth, guard };
    const found = await readGrpcContract(context, asked, signal);

    if (!found.ok) {
        return found;
    }

    return success(grpcContractSummary(found.value.contract, found.value.missing));
}

/**
 * The channel that reads the contract of a request: its definition, or what its server
 * describes. It travels the way a send does and is not one: it never reaches the history. The
 * disposer cuts what is still in flight.
 */
export function registerGrpcContractHandlers(ipc: HandlerIpc, deps: ContractDeps): () => void {
    const inflight = new Set<AbortController>();

    ipc.handle(CHANNELS.grpcContract, async (_event, raw) => {
        const read = inOpenOrigin(grpcContractRequestSchema, raw, deps.readSecret);

        if (!read.ok) {
            return read;
        }

        const controller = new AbortController();

        inflight.add(controller);

        try {
            return await contractOf(deps, read.value.place, read.value.input, controller.signal);
        } catch (error) {
            return failureOfReading(error, deps.transport);
        } finally {
            inflight.delete(controller);
        }
    });

    return () => {
        for (const controller of inflight) {
            controller.abort();
        }

        inflight.clear();
        ipc.removeHandler(CHANNELS.grpcContract);
    };
}
