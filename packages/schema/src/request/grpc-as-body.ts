type Fields = Readonly<Record<string, unknown>>;

function isRecord(value: unknown): value is Fields {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The call a body of type `grpc` holds; nothing for any other body. */
function callOf(body: unknown): Fields | undefined {
    if (!isRecord(body) || body['type'] !== 'grpc') {
        return undefined;
    }

    return Object.fromEntries(Object.entries(body).filter(([key]) => key !== 'type'));
}

/** The record with its body turned into the call a gRPC request keeps; as it is without one. */
function asCall(holder: Fields): Fields {
    const call = callOf(holder['body']);

    if (call === undefined) {
        return holder;
    }

    const rest = Object.entries(holder).filter(([key]) => key !== 'body');

    return { ...Object.fromEntries(rest), grpc: call };
}

function exampleAsCall(example: unknown): unknown {
    if (!isRecord(example) || !isRecord(example['request'])) {
        return example;
    }

    return { ...example, request: asCall(example['request']) };
}

/**
 * The fields of the gRPC request an HTTP request with a gRPC body stands for: how the formats of
 * other clients are read, into the shape every request is read in. Nothing when the body is not a
 * call.
 */
export function grpcFieldsOf(fields: Fields): Record<string, unknown> | undefined {
    if (callOf(fields['body']) === undefined) {
        return undefined;
    }

    const held = Object.entries(asCall(fields)).filter(([key]) => key !== 'method');
    const examples = fields['examples'];

    return {
        ...Object.fromEntries(held),
        ...(Array.isArray(examples) ? { examples: examples.map(exampleAsCall) } : {}),
    };
}
