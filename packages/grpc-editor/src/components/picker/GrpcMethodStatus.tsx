import { useMessages } from '@mandor/i18n';

import type { GrpcContractFacts } from '../../lib/grpc-contract-store.js';
import { grpcFailureLines } from '../../lib/grpc-error-detail.js';
import { grpcMethodIn } from '../../lib/grpc-methods.js';

type GrpcMethodStatusProps = { facts: GrpcContractFacts; method: string };

/**
 * What the person should know of the contract they are choosing from: that it is being read, why
 * it could not be, that the method written is not in it, or what the server did not describe.
 */
export function GrpcMethodStatus({ facts, method }: GrpcMethodStatusProps) {
    const labels = useMessages('grpc');
    const errors = useMessages('errors');
    const { contract, loading } = facts;
    const lines: string[] = [];

    if (loading) {
        lines.push(labels('reading'));
    }

    lines.push(...grpcFailureLines(facts, errors));

    if (contract?.services.length === 0) {
        lines.push(labels('noServices'));
    }

    if (method !== '' && contract !== null && grpcMethodIn(contract, method) === undefined) {
        lines.push(labels('methodGone', { method }));
    }

    if (contract !== null && contract.missing.length > 0) {
        lines.push(labels('undescribed', { services: contract.missing.join(', ') }));
    }

    return (
        <div aria-live="polite" data-part="grpc-method-status">
            {lines.map((line) => (
                <p className="px-2 py-1 text-xs break-words text-text-secondary" key={line}>
                    {line}
                </p>
            ))}
        </div>
    );
}
