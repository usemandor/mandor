/** The deepest a cause is followed: the libraries wrap twice at most. */
const DEPTH = 4;

/**
 * An error and everything the libraries wrapped in it: Socket.IO keeps the error event of its
 * websocket in `description` and the error inside it in `error`, a failed polling request keeps
 * the status in `description` and the cause in its request, and an address with several families
 * raises one error per attempt.
 */
export function errorChainOf(error: unknown, depth = DEPTH): unknown[] {
    if (depth === 0 || typeof error !== 'object' || error === null) {
        return [error];
    }

    const wrapped = [
        fieldOf(error, 'cause'),
        fieldOf(error, 'description'),
        fieldOf(error, 'error'),
        fieldOf(fieldOf(error, 'context'), 'statusText'),
        ...listOf(fieldOf(error, 'errors')),
    ];

    return [
        error,
        ...wrapped
            .filter((each) => each !== undefined)
            .flatMap((each) => errorChainOf(each, depth - 1)),
    ];
}

/** A field of whatever was raised, which may be no object at all. */
export function fieldOf(value: unknown, key: string): unknown {
    return typeof value === 'object' && value !== null ? Reflect.get(value, key) : undefined;
}

function listOf(value: unknown): readonly unknown[] {
    return Array.isArray(value) ? value : [];
}
