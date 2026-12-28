/**
 * The timers of a script, on a clock of its own that the host moves: one callback at a time, the
 * jobs it queued run before the next, in the order Node runs them. Waiting is time of the script,
 * and nothing is left once the run ends. Needs `I`, `abort`, `failing` and `TIMERS_NAME`.
 */
export const TIMERS_GUEST = String.raw`
const LONGEST_DELAY = 2147483647;
let timers = [];
let lastTimer = 0;
let lastTurn = 0;
let loopNow = 0;
let firing;

function schedule(callback, delay, args, repeats) {
    if (typeof callback !== 'function') {
        throw new I.TypeError('The "callback" argument must be of type function');
    }

    const asked = I.Number(delay);
    const after = asked >= 1 && asked <= LONGEST_DELAY ? asked : 1;

    lastTimer += 1;
    lastTurn += 1;
    I.push(timers, { id: lastTimer, turn: lastTurn, due: loopNow + after, every: repeats ? after : 0, callback, args });

    return lastTimer;
}

function cancel(id) {
    const wanted = I.Number(id);
    const kept = [];

    for (let index = 0; index < timers.length; index += 1) {
        if (timers[index].id !== wanted) {
            I.push(kept, timers[index]);
        }
    }

    if (firing !== undefined && firing.id === wanted) {
        firing.every = 0;
    }

    timers = kept;
}

function sooner(one, other) {
    return one.due < other.due || (one.due === other.due && one.turn < other.turn);
}

function soonest() {
    let found;

    for (let index = 0; index < timers.length; index += 1) {
        if (found === undefined || sooner(timers[index], found)) {
            found = timers[index];
        }
    }

    return found;
}

// How long until the next one, seen at the time given; -1 when nothing waits.
function waitFor(now) {
    const next = soonest();

    if (next === undefined || failing()) {
        return -1;
    }

    return next.due > now ? next.due - now : 0;
}

function fire() {
    const next = soonest();

    if (next === undefined) {
        return;
    }

    cancel(next.id);
    loopNow = next.due > loopNow ? next.due : loopNow;
    firing = next;

    try {
        I.apply(next.callback, undefined, next.args);
    } catch (thrown) {
        abort(thrown);
    }

    firing = undefined;

    if (next.every > 0) {
        lastTurn += 1;
        next.turn = lastTurn;
        next.due = loopNow + next.every;
        I.push(timers, next);
    }
}

// The answer of a send came at this time: what it schedules counts from here.
function turnTo(now) {
    loopNow = now > loopNow ? now : loopNow;
}

I.define(globalThis, TIMERS_NAME, { value: I.setPrototypeOf({ waitFor, fire, turnTo }, null) });

function setTimeout(callback, delay, ...args) {
    return schedule(callback, delay, args, false);
}

function setInterval(callback, delay, ...args) {
    return schedule(callback, delay, args, true);
}

function clearTimeout(id) {
    cancel(id);
}

function clearInterval(id) {
    cancel(id);
}
`;
