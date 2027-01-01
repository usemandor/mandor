import type { SubscriptionEntry } from '@mandor/schema';

/** One line of the table of subscriptions: an entry and the name its row is drawn under. */
export type SubscriptionLine = { id: string; entry: SubscriptionEntry };

export function blankSubscriptionLine(): SubscriptionLine {
    return { id: crypto.randomUUID(), entry: { destination: '', enabled: true } };
}

/** The lines of what is saved; with nothing saved, one line waiting to be written. */
export function linesOfSubscriptions(saved: readonly SubscriptionEntry[]): SubscriptionLine[] {
    if (saved.length === 0) {
        return [blankSubscriptionLine()];
    }

    return saved.map((entry) => ({ id: crypto.randomUUID(), entry }));
}

/** The saved lines, each under a key of its own: two of them may write one filter. */
export function keyedSubscriptions(
    saved: readonly SubscriptionEntry[],
): { key: string; entry: SubscriptionEntry }[] {
    const seen = new Map<string, number>();

    return saved.map((entry) => {
        const nth = seen.get(entry.destination) ?? 0;

        seen.set(entry.destination, nth + 1);

        return { key: `${String(nth)} ${entry.destination}`, entry };
    });
}

/** What the file keeps: a line with no filter subscribes to nothing. */
export function writtenSubscriptions(lines: readonly SubscriptionLine[]): SubscriptionEntry[] {
    return lines.map((line) => line.entry).filter((entry) => entry.destination.trim() !== '');
}

export function sameSubscriptions(
    one: readonly SubscriptionEntry[],
    other: readonly SubscriptionEntry[],
): boolean {
    return JSON.stringify(one) === JSON.stringify(other);
}

/** The filters two lines claim: the broker would keep only one of them. */
export function repeatedFilters(lines: readonly SubscriptionLine[]): ReadonlySet<string> {
    const filters = writtenSubscriptions(lines).map((entry) => entry.destination);

    return new Set(filters.filter((filter, index) => filters.indexOf(filter) !== index));
}
