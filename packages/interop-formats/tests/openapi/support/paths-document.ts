import type { InteropDocument, InteropHttpOperation, InteropOperation } from '@mandor/interop-core';

/** One http part of an operation as the tests want it, ready for one field to change. */
export function httpOf(overrides: Partial<InteropHttpOperation> = {}): InteropHttpOperation {
    return {
        method: 'GET',
        path: '/pets',
        tags: [],
        parameters: [],
        responses: [],
        security: null,
        ...overrides,
    };
}

/**
 * One operation of the model as the tests want it, ready for one field to change. It is called by
 * its route, the one name a document says of itself.
 */
export function operationOf(overrides: Partial<InteropOperation> = {}): InteropOperation {
    const { method, path } = overrides.http ?? httpOf();

    return {
        name: `${method} ${path}`,
        channel: '/pets',
        direction: 'outgoing',
        security: [],
        http: httpOf(),
        extras: {},
        ...overrides,
    };
}

/** A document of the model as the tests want it, ready for one field to change. */
export function documentOf(overrides: Partial<InteropDocument> = {}): InteropDocument {
    return {
        name: 'Tienda',
        sourceId: '',
        servers: [],
        security: {},
        channels: [],
        operations: [],
        defaultSecurity: [],
        payloadSchemas: {},
        notes: [],
        extras: {},
        ...overrides,
    };
}
