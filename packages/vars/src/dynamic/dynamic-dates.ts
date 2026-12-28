import { randomBelow } from './random-below.js';

const DAY = 86_400_000;

function fromNow(milliseconds: number): string {
    return new Date(Date.now() + milliseconds).toISOString();
}

/** From one month to three years ago. */
export function dynamicDatePast(): string {
    return fromNow(-(30 * DAY + randomBelow(1065 * DAY)));
}

/** From tomorrow to two years ahead. */
export function dynamicDateFuture(): string {
    return fromNow(DAY + randomBelow(729 * DAY));
}

/** Within the last three days. */
export function dynamicDateRecent(): string {
    return fromNow(-randomBelow(3 * DAY));
}
