import type { Contract, MethodSummary, MissingService } from '@mandor/grpc';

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

/** A method of a service the server would not describe is not one it lacks: it says why. */
function assertDescribed(missing: readonly MissingService[], name: string): void {
    const [service] = serviceNamedBy(name);
    const denied = missing.find((entry) => entry.denied === true && entry.service === service);

    if (denied !== undefined) {
        throw new GrpcSendError('grpc-reflection', denied.reason);
    }
}

/** The method a contract has by the name `package.Service/Method`. */
export function methodNamed(
    contract: Contract,
    name: string,
    missing: readonly MissingService[] = [],
): MethodSummary {
    const methods = contract.services.flatMap((service) => service.methods);
    const method = methods.find((candidate) => candidate.path === `/${name}`);

    if (method === undefined) {
        assertDescribed(missing, name);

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
    missing?: readonly MissingService[],
): { method: MethodSummary; shape: GrpcShape } {
    const method = methodNamed(contract, name, missing);
    const shape = SHAPE_OF_KIND[method.kind];

    if (shape === undefined) {
        throw new GrpcSendError('grpc-streaming-method', `${name} streams from the client`);
    }

    return { method, shape };
}
