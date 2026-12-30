import type { ResponseContent } from '@mandor/schema';
import { z } from 'zod';

/** An example as it is read once the shared response it calls was looked for. */
const CALL = z.looseObject({ name: z.string(), status: z.string(), $ref: z.string() });

/** An example that calls a shared response, as the write tools take it back. */
function told(example: unknown): unknown {
    const call = CALL.safeParse(example);

    if (!call.success) {
        return example;
    }

    const { name, status, $ref } = call.data;

    // One that is gone answers nothing: it has no status to tell.
    return { name, shared: $ref, ...(status === '' ? {} : { status }) };
}

/**
 * The fields of an item with its calls told by name, response and status: what the response
 * answers is read with get_response, and sending the list back changes nothing.
 */
export function withCallsTold(held: Record<string, unknown>): Record<string, unknown> {
    const { examples } = held;

    return Array.isArray(examples) ? { ...held, examples: examples.map(told) } : held;
}

/** A call may repeat the status of its response, as get_item tells it, and no other. */
export function assertRepeatedStatus(
    shared: string,
    said: string | undefined,
    held: ResponseContent | undefined,
): void {
    if (said !== undefined && held !== undefined && said !== held.status) {
        throw new Error(
            `"${shared}" answers ${held.status}, not ${said}: change it with save_response.`,
        );
    }
}
