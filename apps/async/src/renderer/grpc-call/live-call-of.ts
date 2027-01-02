import type { LiveOperation } from '../operation-composer/live-operations-store.js';

/** The newest call of a method that is alive: the one the buttons of the composer act on. */
export function liveCallOf(
    operations: readonly LiveOperation[] | undefined,
    method: string,
): LiveOperation | undefined {
    return operations?.findLast((operation) => operation.call?.method === method);
}

/** The newest call of a method that still takes messages; none when the next send starts one. */
export function sendableCallOf(
    operations: readonly LiveOperation[] | undefined,
    method: string,
): LiveOperation | undefined {
    return operations?.findLast(
        (operation) => operation.call?.method === method && operation.call.sending,
    );
}
