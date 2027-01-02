import type { Contract, MethodSummary, MissingService } from '@mandor/grpc';
import type { GrpcContractSummary, GrpcMethodView } from '@mandor/ipc';

import { grpcMessageSchemas } from './grpc-message-schema.js';

function methodView(contract: Contract, method: MethodSummary): GrpcMethodView {
    const { name, kind, input, comment } = method;
    const example = JSON.stringify(contract.exampleInputOf(input), null, 4);

    // A request keeps its method without the leading slash of the HTTP path.
    return { path: method.path.slice(1), name, kind, input, comment, example };
}

/** A service the server would not describe is named with what it said. */
function namedMissing({ service, reason, denied }: MissingService): string {
    return denied === true ? `${service} (${reason})` : service;
}

/** A contract as the window reads it: its methods, and what each one takes. */
export function grpcContractSummary(
    contract: Contract,
    missing: readonly MissingService[],
): GrpcContractSummary {
    const services = contract.services.map(({ name, comment, methods }) => ({
        name,
        comment,
        methods: methods.map((method) => methodView(contract, method)),
    }));
    const inputs = services.flatMap((service) => service.methods.map((method) => method.input));

    return {
        services,
        definitions: JSON.stringify(grpcMessageSchemas(contract, inputs)),
        missing: missing.map(namedMissing),
    };
}
