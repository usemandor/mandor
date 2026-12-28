import type { CollectionRunStep } from '@mandor/runner';

/**
 * Why a request was not sent or ended, as one text: the same for every request it stopped. The
 * names it left undefined are part of it, since what a person has to define is told by them.
 */
export function causeOf({ error, undefinedVariables = [] }: CollectionRunStep): string | null {
    if (error === null) {
        return null;
    }

    return [`${error.code}: ${error.message}`, ...undefinedVariables.toSorted()].join('\n');
}

/** The steps in order, those a same cause stopped together at the place of the first. */
export function byCause(steps: readonly CollectionRunStep[]): CollectionRunStep[][] {
    const groups = new Map<string, CollectionRunStep[]>();

    for (const [index, step] of steps.entries()) {
        const key = causeOf(step) ?? String(index);

        groups.set(key, [...(groups.get(key) ?? []), step]);
    }

    return [...groups.values()];
}
