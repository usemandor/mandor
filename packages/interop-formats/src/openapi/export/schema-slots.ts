import { isRecord } from '@mandor/interop-core';

/** The paths of a document: what each method of each one holds. */
export type Paths = Record<string, Record<string, unknown>>;

/** A schema of an operation replaced, told the name its parameter or header goes by. */
export type MapSlot = (schema: unknown, label?: string) => unknown;

/** The paths with each schema their operations show replaced by what `map` answers for it. */
export function mapSchemaSlots(paths: Paths, map: MapSlot): Paths {
    return mapEntries(paths, (item) =>
        mapEntries(item, (operation) => operationOf(operation, map)),
    ) as Paths;
}

function operationOf(operation: unknown, map: MapSlot): unknown {
    if (!isRecord(operation)) {
        return operation;
    }

    const { parameters, requestBody, responses } = operation;

    return {
        ...operation,
        ...(Array.isArray(parameters) && {
            parameters: parameters.map((each) => slotOf(each, map)),
        }),
        ...(isRecord(requestBody) && { requestBody: contentOf(requestBody, map) }),
        ...(isRecord(responses) && {
            responses: mapEntries(responses, (response) => responseOf(response, map)),
        }),
    };
}

function responseOf(response: unknown, map: MapSlot): unknown {
    if (!isRecord(response)) {
        return response;
    }

    const { headers } = response;

    return {
        ...(contentOf(response, map) as Record<string, unknown>),
        ...(isRecord(headers) && {
            headers: mapEntries(headers, (header, name) => slotOf(header, map, name)),
        }),
    };
}

/** What holds a schema under each media type. */
function contentOf(holder: Record<string, unknown>, map: MapSlot): unknown {
    const { content } = holder;

    return isRecord(content)
        ? { ...holder, content: mapEntries(content, (media) => slotOf(media, map)) }
        : holder;
}

/** What holds one schema, under its `name` when it goes by one. */
function slotOf(holder: unknown, map: MapSlot, name?: string): unknown {
    if (!isRecord(holder) || holder['schema'] === undefined) {
        return holder;
    }

    const label = name ?? (typeof holder['name'] === 'string' ? holder['name'] : undefined);

    return { ...holder, schema: map(holder['schema'], label) };
}

function mapEntries<Value>(
    record: Record<string, Value>,
    map: (value: Value, key: string) => unknown,
): Record<string, unknown> {
    return Object.fromEntries(Object.entries(record).map(([key, value]) => [key, map(value, key)]));
}
