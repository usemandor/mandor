import { isPending, type Session } from './session.js';
import { timerQueueOf, type TimerQueue } from './timer-queue.js';

/** What a run waits on between jobs: the answers of main, and the timers of the script. */
type Loop = {
    session: Session;
    handle: Parameters<typeof isPending>[1];
    timers: TimerQueue | undefined;
    began: number;
    /** The wait for the next answer, kept: a timer may come due while it is still open. */
    answering: Promise<void> | undefined;
};

export function newLoop(session: Session, handle: Loop['handle']): Loop {
    const timers = timerQueueOf(session.context);

    return { session, handle, timers, began: performance.now(), answering: undefined };
}

function sinceStart(loop: Loop): number {
    return performance.now() - loop.began;
}

function sleep(ms: number): { done: Promise<void>; stop: () => void } {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const done = new Promise<void>((resolve) => {
        timer = setTimeout(resolve, ms);
    });

    return {
        done,
        stop: () => {
            clearTimeout(timer);
        },
    };
}

async function takeAnswer(loop: Loop): Promise<void> {
    if (await loop.session.bridge?.next()) {
        loop.timers?.turnTo(sinceStart(loop));
    }
}

function answer(loop: Loop): Promise<void> {
    loop.answering ??= takeAnswer(loop).finally(() => {
        loop.answering = undefined;
    });

    return loop.answering;
}

function fire(loop: Loop): void {
    loop.session.clock.measure(() => loop.timers?.fire());
}

/** Waits for a timer alone: the wait is time of the script, and never past its limit. */
async function waitTimer(loop: Loop, wait: number): Promise<void> {
    const { clock, runMs } = loop.session;
    const from = performance.now();

    await sleep(Math.min(wait, runMs + 1)).done;
    clock.spend(performance.now() - from);

    if (!clock.exceeded) {
        fire(loop);
    }
}

/** Waits for whichever comes first; while a send is open, the wait is time of the send. */
async function waitEither(loop: Loop, wait: number): Promise<void> {
    const due = sleep(wait);
    const first = await Promise.race([
        answer(loop).then(() => 'answer'),
        due.done.then(() => 'timer'),
    ]);

    due.stop();

    if (first === 'timer') {
        fire(loop);
    }
}

function sending(loop: Loop): boolean {
    const { bridge, context } = loop.session;

    return bridge !== undefined && bridge.pending > 0 && isPending(context, loop.handle);
}

/** Waits for the next thing that can move the script; false when nothing can. */
export async function step(loop: Loop): Promise<boolean> {
    const wait = loop.timers?.waitFor(sinceStart(loop)) ?? -1;
    const open = sending(loop);

    if (wait < 0 && !open) {
        return false;
    }

    if (wait < 0) {
        await answer(loop);

        return true;
    }

    await (open ? waitEither(loop, wait) : waitTimer(loop, wait));

    return true;
}
