/** The keys a list must hold again, and the ones it must let go. */
export type OrderMoves = { bring: ReadonlySet<string>; drop: ReadonlySet<string> };

/**
 * The order of today with what comes back at its place: after the nearest of those it followed
 * in `before` that is still there, or first. What is reordered or added since stays as it is.
 */
export function mergedOrder(
    today: readonly string[],
    before: readonly string[],
    { bring, drop }: OrderMoves,
): string[] {
    const order = today.filter((key) => !drop.has(key));

    for (const [at, key] of before.entries()) {
        if (!bring.has(key) || order.includes(key)) {
            continue;
        }

        const followed = before.slice(0, at).findLast((each) => order.includes(each));

        order.splice(followed === undefined ? 0 : order.indexOf(followed) + 1, 0, key);
    }

    return order;
}
