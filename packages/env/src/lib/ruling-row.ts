import type { Variable } from '@mandor/schema';

/**
 * The row of a name that gives its value: the last one switched on, as a resolution reads the
 * list. With none switched on, the last of them.
 */
export function rulingRow(variables: readonly Variable[], name: string): Variable | undefined {
    const rows = variables.filter((variable) => variable.name === name);

    return rows.findLast((row) => row.enabled) ?? rows.at(-1);
}
