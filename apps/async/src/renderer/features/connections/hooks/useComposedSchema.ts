import { grpcContractStore, grpcMessageSchemaOf, grpcMethodIn } from '@mandor/grpc-editor';
import { useStore } from 'zustand';

import { useConnectionGrpcPlace } from './useConnectionGrpcPlace.js';

type Composed = { event?: string | undefined; schema?: string | undefined };

/**
 * The JSON Schema what is composed is judged by: its own, and else, on a gRPC connection whose
 * contract has been read, what the method it names takes. Empty when there is neither.
 */
export function useComposedSchema(connectionId: string, composed: Composed | undefined): string {
    const { place } = useConnectionGrpcPlace(connectionId);
    const contract = useStore(grpcContractStore, (state) => state.facts[place]?.contract ?? null);
    const { event = '', schema = '' } = composed ?? {};
    const named = grpcMethodIn(contract, event);

    if (schema !== '' || contract === null || named === undefined) {
        return schema;
    }

    return grpcMessageSchemaOf(contract, named.input) ?? '';
}
