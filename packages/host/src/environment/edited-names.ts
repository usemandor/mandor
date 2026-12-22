import type { Variable } from '@mandor/schema';

/** What a list says of one name, every row of it: whether it is on, and its value. */
function saidOf(variables: readonly Variable[], name: string): string {
    const rows = variables.filter((variable) => variable.name === name);

    return JSON.stringify(rows.map(({ enabled, value }) => [enabled, value]));
}

/**
 * The names the person gave another value, turned on or off, wrote or took away. Marking one as a
 * secret is none of that. A secret that was not typed again travels empty, as the file holds it.
 */
export function editedNames(before: readonly Variable[], after: readonly Variable[]): string[] {
    const names = new Set([...before, ...after].map(({ name }) => name));

    return [...names].filter((name) => saidOf(before, name) !== saidOf(after, name));
}
