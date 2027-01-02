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

/** The most methods a menu draws at once: past a few hundred, opening it is felt. */
const METHODS_DRAWN = 100;

/** The matching services as far as a menu draws them, and how many methods are left out. */
export function grpcServicesShown(
    services: readonly GrpcServiceView[],
    query: string,
): { services: GrpcServiceView[]; hidden: number } {
    const matching = grpcServicesMatching(services, query);
    const total = matching.reduce((sum, { methods }) => sum + methods.length, 0);
    let room = METHODS_DRAWN;

    const shown = matching.map((service) => {
        const methods = service.methods.slice(0, room);

        room -= methods.length;

        return { ...service, methods };
    });

    return {
        services: shown.filter((service) => service.methods.length > 0),
        hidden: total - (METHODS_DRAWN - room),
    };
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
