let starts = 0;

/** A number that grows with every job a card starts to follow: the last one stands at the bottom. */
export function nextStart(): number {
    starts += 1;

    return starts;
}
