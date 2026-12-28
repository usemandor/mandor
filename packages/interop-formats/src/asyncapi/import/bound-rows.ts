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

/** The value a row starts with is the one the schema writes, in the order a sample reads it. */
function saidBy(property: unknown): Pick<RequestLine, 'value' | 'description'> {
    const written = isRecord(property) ? property : {};
    const { const: fixed, default: preset, examples, enum: choices, description } = written;
    const value = [fixed, preset, firstOf(examples), firstOf(choices)].find(isScalar);

    return {
        value: value === undefined ? '' : String(value),
        ...(typeof description === 'string' ? { description } : {}),
    };
}

function isScalar(value: unknown): value is string | number | boolean {
    return ['string', 'number', 'boolean'].includes(typeof value);
}

function firstOf(list: unknown): unknown {
    return Array.isArray(list) ? list[0] : undefined;
}
