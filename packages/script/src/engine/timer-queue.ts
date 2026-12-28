import type { QuickJSContext, QuickJSHandle } from 'quickjs-emscripten-core';

/** The name the guest leaves the queue of its timers under, for the host to move its clock. */
export const HOST_TIMERS = 'mandorTimers';

export type TimerQueue = {
    /** How long until the next timer, seen at `now` since the script began; -1 when none waits. */
    waitFor(now: number): number;
    /** Runs the callback of the next timer. */
    fire(): void;
    /** Says what time it is after a wait that was no timer's. */
    turnTo(now: number): void;
};

/** The number a call gave; a call that gives none counts as zero. */
function numberOf(context: QuickJSContext, handle: QuickJSHandle): number {
    if (context.typeof(handle) !== 'number') {
        return 0;
    }

    return context.getNumber(handle);
}

/** Calls one function of the guest queue; a call the clock stopped gives nothing. */
function called(
    context: QuickJSContext,
    name: keyof TimerQueue,
    args: readonly number[],
): number | undefined {
    const queue = context.getProp(context.global, HOST_TIMERS);
    const method = context.getProp(queue, name);
    const handles: QuickJSHandle[] = args.map((value) => context.newNumber(value));
    const result = context.callFunction(method, context.undefined, ...handles);

    queue.dispose();
    method.dispose();
    handles.forEach((handle) => {
        handle.dispose();
    });

    if (result.error) {
        result.error.dispose();

        return undefined;
    }

    const value = numberOf(context, result.value);

    result.value.dispose();

    return value;
}

/** The queue of the guest, when the script names a timer; nothing otherwise. */
export function timerQueueOf(context: QuickJSContext): TimerQueue | undefined {
    const queue = context.getProp(context.global, HOST_TIMERS);
    const there = context.typeof(queue) === 'object';

    queue.dispose();

    if (!there) {
        return undefined;
    }

    return {
        waitFor: (now) => called(context, 'waitFor', [now]) ?? -1,
        fire: () => {
            called(context, 'fire', []);
        },
        turnTo: (now) => {
            called(context, 'turnTo', [now]);
        },
    };
}
