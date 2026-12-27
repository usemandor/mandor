import { type InteropChannel, type InteropServer, isRecord } from '@mandor/interop-core';
import type { RequestLine } from '@mandor/schema';

/** The rows the `ws` binding of a channel offered on this server says it sends. */
export function boundRowsOf(
    { name }: InteropServer,
    channels: readonly InteropChannel[],
): { headers?: RequestLine[]; params?: RequestLine[] } {
    const offered = channels.filter(({ servers }) => servers?.includes(name) ?? true);
    const ws = offered.map(wsOf).find((each) => each !== undefined);
    const headers = rowsOf(ws?.['headers']);
    const params = rowsOf(ws?.['query']);

    return {
        ...(headers.length === 0 ? {} : { headers }),
        ...(params.length === 0 ? {} : { params }),
    };
}

function wsOf({ extras }: InteropChannel): Record<string, unknown> | undefined {
    const bindings = extras['bindings'];
    const ws = isRecord(bindings) ? bindings['ws'] : undefined;

    return isRecord(ws) ? ws : undefined;
}

/** One row for each property of the object, with the value it starts with. */
function rowsOf(schema: unknown): RequestLine[] {
    const properties = isRecord(schema) ? schema['properties'] : undefined;

    if (!isRecord(properties)) {
        return [];
    }

    const required = isRecord(schema) ? schema['required'] : undefined;

    return Object.entries(properties).map(([key, property]) => ({
        key,
        ...saidBy(property),
        enabled: true,
        ...(Array.isArray(required) && required.includes(key) ? { required: true } : {}),
    }));
}

function saidBy(property: unknown): Pick<RequestLine, 'value' | 'description'> {
    const { default: value, description } = isRecord(property) ? property : {};

    return {
        value: ['string', 'number', 'boolean'].includes(typeof value) ? String(value) : '',
        ...(typeof description === 'string' ? { description } : {}),
    };
}
