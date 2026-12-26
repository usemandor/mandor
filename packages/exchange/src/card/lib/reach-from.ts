/**
 * The rows that stay drawn wherever the list is scrolled to, so every key finds where to go: the
 * one the keyboard is on, the one before and the one after it, and the two ends.
 */
export function reachFrom(stops: readonly string[], stop: string | undefined): string[] {
    const at = stops.findIndex((id) => id === stop);

    return [0, at - 1, at, at + 1, stops.length - 1].flatMap((index) => stops[index] ?? []);
}
