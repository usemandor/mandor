import { useMessages } from '@mandor/i18n';
import type { GrpcContractSummary, GrpcMethodView } from '@mandor/ipc';
import type { GrpcBlock } from '@mandor/schema';
import { MenuLabel } from '@mandor/ui';

import { grpcMethodIn, grpcServicesMatching, messageForMethod } from '../../lib/grpc-methods.js';
import { GrpcMethodLine } from './GrpcMethodLine.js';

type GrpcMethodListProps = {
    block: GrpcBlock;
    contract: GrpcContractSummary | null;
    /** What was typed to narrow the methods. */
    query: string;
    onChoose: (changes: Partial<GrpcBlock>) => void;
};

/** The methods of the contract, each under its service. */
export function GrpcMethodList({ block, contract, onChoose, query }: GrpcMethodListProps) {
    const labels = useMessages('grpc');

    if (contract === null) {
        return null;
    }

    const services = grpcServicesMatching(contract.services, query);
    const previous = grpcMethodIn(contract, block.method);

    function pick(method: GrpcMethodView): void {
        onChoose({ message: messageForMethod(block, previous, method), method: method.path });
    }

    return (
        <div className="max-h-80 overflow-y-auto" data-part="grpc-method-list">
            <NoMatch shown={query !== '' && services.length === 0} label={labels('noMatch')} />
            {services.map((service) => (
                <div key={service.name}>
                    <MenuLabel>{service.name}</MenuLabel>
                    {service.methods.map((method) => (
                        <GrpcMethodLine
                            chosen={method.path === block.method}
                            key={method.path}
                            method={method}
                            onPick={pick}
                        />
                    ))}
                </div>
            ))}
        </div>
    );
}

function NoMatch({ label, shown }: { label: string; shown: boolean }) {
    if (!shown) {
        return null;
    }

    return <p className="px-2 py-1 text-xs text-text-secondary">{label}</p>;
}
