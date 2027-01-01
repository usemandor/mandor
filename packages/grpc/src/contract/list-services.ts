import { type Method, Namespace, type NamespaceBase, type Root, Service } from 'protobufjs';

import type { MethodKind, MethodSummary, ServiceSummary } from './contract.js';

/** Every service of the contract, wherever its package puts it. */
export function listServices(root: Root): ServiceSummary[] {
    return servicesIn(root).map(summarise);
}

function servicesIn(namespace: NamespaceBase): Service[] {
    return namespace.nestedArray.flatMap((nested) => {
        if (nested instanceof Service) {
            return [nested];
        }

        return nested instanceof Namespace ? servicesIn(nested) : [];
    });
}

function summarise(service: Service): ServiceSummary {
    const name = service.fullName.slice(1);

    return {
        name,
        comment: service.comment ?? null,
        methods: service.methodsArray.map((method) => summariseMethod(name, service, method)),
    };
}

function summariseMethod(serviceName: string, service: Service, method: Method): MethodSummary {
    return {
        name: method.name,
        path: `/${serviceName}/${method.name}`,
        kind: kindOf(Boolean(method.requestStream), Boolean(method.responseStream)),
        input: service.lookupType(method.requestType).fullName.slice(1),
        output: service.lookupType(method.responseType).fullName.slice(1),
        comment: method.comment ?? null,
    };
}

/** The four kinds come from which side sends more than one message. */
function kindOf(clientStreams: boolean, serverStreams: boolean): MethodKind {
    if (clientStreams) {
        return serverStreams ? 'bidi' : 'client';
    }

    return serverStreams ? 'server' : 'unary';
}
