import { failure, type Err } from '@mandor/ipc';

/** Why an open in flight was stopped: the person closed it, or opened it again. */
export type OpeningEnd = 'closed' | 'replaced';

/** The refusal of an open that was stopped on its way: the person's choice, not a fault. */
export function cancelledOpen(): Err {
    return failure('ws-open-cancelled', 'The open was cancelled.');
}

/** What waits for one open to leave the slot, each after what was asked before it. */
type Queue = { leave: () => void; last: Promise<unknown> };

const queues = new WeakMap<AbortController, Queue>();

function newQueue(): Queue {
    const { promise, resolve } = Promise.withResolvers<undefined>();

    return {
        leave: () => {
            resolve(undefined);
        },
        last: promise,
    };
}

/**
 * Makes a new open the one of the connection. The open it replaces is stopped wherever it waits,
 * so the controller is the identity of an open: no counter says which one is the latest.
 */
export function beginOpening(
    opening: Map<string, AbortController>,
    connectionId: string,
): AbortController {
    const controller = new AbortController();

    opening.get(connectionId)?.abort('replaced' satisfies OpeningEnd);
    opening.set(connectionId, controller);
    queues.set(controller, newQueue());

    return controller;
}

/**
 * Whether no open of the connection began after this one. A close stops an open and leaves it in
 * the slot until the open itself ends, so a newer open is the only one that takes its place.
 */
export function isLatestOpening(
    opening: Map<string, AbortController>,
    connectionId: string,
    controller: AbortController,
): boolean {
    return opening.get(connectionId) === controller;
}

/**
 * Runs what is asked of a connection once its open in flight has left the slot, after whatever was
 * asked before it. Nothing is run, and nothing answered, when no open is in flight.
 */
export function afterOpening<Answer>(
    opening: ReadonlyMap<string, AbortController>,
    connectionId: string,
    ask: () => Promise<Answer>,
): Promise<Answer> | undefined {
    const controller = opening.get(connectionId);
    const queue = controller === undefined ? undefined : queues.get(controller);

    if (queue === undefined) {
        return undefined;
    }

    const answer = queue.last.then(ask);

    // A refused ask is its caller's to hear; the ones behind it still have their turn.
    queue.last = answer.catch(() => undefined);

    return answer;
}

/** Lets an open go once the port has its socket or it ended; the entry of a newer open stays. */
export function endOpening(
    opening: Map<string, AbortController>,
    connectionId: string,
    controller: AbortController,
): void {
    queues.get(controller)?.leave();

    if (opening.get(connectionId) === controller) {
        opening.delete(connectionId);
    }
}
