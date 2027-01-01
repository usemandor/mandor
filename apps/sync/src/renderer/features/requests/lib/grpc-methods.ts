import type { GrpcContractSummary, GrpcMethodView, GrpcServiceView } from '@mandor/ipc';
import type { GrpcBlock } from '@mandor/schema';

/** The method a request names, or nothing while the contract does not have it. */
export function grpcMethodIn(
    contract: GrpcContractSummary | null,
    path: string,
): GrpcMethodView | undefined {
    return contract?.services
        .flatMap((service) => service.methods)
        .find((method) => method.path === path);
}

/** The services with a method that matches what was typed: by the service or by the method. */
export function grpcServicesMatching(
    services: readonly GrpcServiceView[],
    query: string,
): GrpcServiceView[] {
    const wanted = query.trim().toLowerCase();

    return services
        .map((service) => ({
            ...service,
            methods: service.methods.filter((method) => method.path.toLowerCase().includes(wanted)),
        }))
        .filter((service) => service.methods.length > 0);
}

/**
 * The message a request takes with another method: the example of the new one, unless the person
 * wrote something of their own, which no choice of method throws away.
 */
export function messageForMethod(
    block: GrpcBlock,
    previous: GrpcMethodView | undefined,
    next: GrpcMethodView,
): string {
    const untouched = block.message.trim() === '' || block.message === previous?.example;

    return untouched ? next.example : block.message;
}

/**
 * The JSON Schema of the message of a method, as text: what the editor suggests from and underlines
 * against. Nothing for a type the definitions do not describe.
 */
export function grpcMessageSchemaOf(
    contract: GrpcContractSummary,
    input: string,
): string | undefined {
    const definitions = JSON.parse(contract.definitions) as Record<string, unknown>;

    if (!Object.hasOwn(definitions, input)) {
        return undefined;
    }

    return JSON.stringify({ $ref: `#/$defs/${input}`, $defs: definitions });
}
