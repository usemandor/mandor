import { type InteropSecurityScheme, isRecord } from '@mandor/interop-core';

/** The places an api key travels in a request. The `apiKey` of AsyncAPI is another thing. */
const KEY_PLACES: ReadonlySet<unknown> = new Set(['cookie', 'header', 'query']);

/**
 * A scheme of the model as AsyncAPI 3 writes it. The model names them as OpenAPI does: an api key
 * of a header or a query is `httpApiKey` here, and a flow offers its scopes as `availableScopes`.
 */
export function asyncapiSchemeOf({ type, extras }: InteropSecurityScheme): Record<string, unknown> {
    const sentInRequest = type === 'apiKey' && KEY_PLACES.has(extras['in']);

    return {
        type: sentInRequest ? 'httpApiKey' : type,
        ...extras,
        ...(isRecord(extras['flows']) ? { flows: flowsOf(extras['flows']) } : {}),
    };
}

function flowsOf(flows: Record<string, unknown>): Record<string, unknown> {
    return Object.fromEntries(Object.entries(flows).map(([name, flow]) => [name, flowOf(flow)]));
}

function flowOf(flow: unknown): unknown {
    if (!isRecord(flow) || flow['scopes'] === undefined) {
        return flow;
    }

    const { scopes, ...rest } = flow;

    return { ...rest, availableScopes: scopes };
}
