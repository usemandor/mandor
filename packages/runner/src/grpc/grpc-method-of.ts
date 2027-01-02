import type { Contract, MethodSummary } from '@mandor/grpc';

import { GrpcSendError } from './grpc-send-error.js';
import { type GrpcShape, SHAPE_OF_KIND } from './grpc-shape.js';

/**
 * The service of a method named `package.Service/Method`: all a send asks a server to describe.
 * None for a name without one, which leaves nothing to ask.
 */
export function serviceNamedBy(method: string): string[] {
    const slash = method.lastIndexOf('/');

    return slash > 0 ? [method.slice(0, slash)] : [];
}

/** The method a contract has by the name `package.Service/Method`. */
export function methodNamed(contract: Contract, name: string): MethodSummary {
    const methods = contract.services.flatMap((service) => service.methods);
    const method = methods.find((candidate) => candidate.path === `/${name}`);

    if (method === undefined) {
        throw new GrpcSendError(
            'grpc-method',
            name === '' ? 'no method is chosen' : `no method ${name}`,
        );
    }

    return method;
}

/** The method of a request that is sent once, and how its answer reads. */
export function grpcMethodOf(
    contract: Contract,
    name: string,
): { method: MethodSummary; shape: GrpcShape } {
    const method = methodNamed(contract, name);
    const shape = SHAPE_OF_KIND[method.kind];

    if (shape === undefined) {
        throw new GrpcSendError('grpc-streaming-method', `${name} streams from the client`);
    }

    return { method, shape };
}
