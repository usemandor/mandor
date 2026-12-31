import { createHook } from 'node:async_hooks';

/** What the runtime calls a timer and a TCP socket when it opens one. */
const WATCHED = new Set(['Timeout', 'TCPWRAP']);

/** The class of a timer, which the runtime does not export. */
const TIMER = timerClass();

/** Deep enough to reach past a library, to the code that asked it for a timer. */
const FRAMES = 20;

function timerClass(): new () => NodeJS.Timeout {
    const timer = setTimeout(String, 0);

    clearTimeout(timer);

    return timer.constructor as new () => NodeJS.Timeout;
}

/** The frames that tell whose it is: neither of the runtime nor of this file. */
function framesOf(stack: string): string {
    return stack
        .split('\n')
        .slice(1)
        .filter((line) => !/node:|opened-since\.ts/u.test(line))
        .slice(0, 6)
        .join('\n');
}

/** A timer nobody waits for keeps nothing running; a socket is held while it is open. */
function isHeld(resource: object): boolean {
    return !(resource instanceof TIMER) || resource.hasRef();
}

/** What a stretch of a test opened and has not closed. */
export type Opened = { left: () => string; stop: () => void };

/**
 * Notes each timer and socket opened from now on, with where it was asked for. A count says that
 * something was left and nothing else, and what leaves it once in a hundred runs of another
 * machine has to be told by the run that saw it.
 */
export function openedSince(): Opened {
    const open = new Map<number, { type: string; resource: object; stack: string }>();
    const hook = createHook({
        init(id, type, _trigger, resource) {
            if (!WATCHED.has(type)) {
                return;
            }

            const limit = Error.stackTraceLimit;

            Error.stackTraceLimit = FRAMES;
            open.set(id, { type, resource, stack: new Error(type).stack ?? '' });
            Error.stackTraceLimit = limit;
        },
        destroy(id) {
            open.delete(id);
        },
    }).enable();

    return {
        left: () =>
            [...open.values()]
                .filter(({ resource }) => isHeld(resource))
                .map(({ type, stack }) => `${type}\n${framesOf(stack)}`)
                .join('\n'),
        stop: () => {
            hook.disable();
        },
    };
}
