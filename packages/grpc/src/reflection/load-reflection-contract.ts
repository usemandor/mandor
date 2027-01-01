import type { ReflectedContract } from './reflect.js';
import type { ReflectionOptions } from './reflection-stream.js';

/** Reads the services a server describes. Rejects with a `ReflectionError`. */
export async function loadReflectionContract(
    options: ReflectionOptions,
): Promise<ReflectedContract> {
    const { reflect } = await import('./reflect.js');

    return reflect(options);
}
