/** What a read takes to answer only some of what it holds. */
export const FIELDS_DESCRIPTION =
    'Only these, beside the id, the name and the hash: ["body"]. Absent answers it whole.';

/**
 * The fields asked of `held`, and its name; all of it when none is asked. A name that is no field
 * is refused with those there are.
 */
export function pickedFields(
    held: Record<string, unknown>,
    asked: readonly string[] | undefined,
    valid: readonly string[],
): Record<string, unknown> {
    if (asked === undefined) {
        return held;
    }

    const names = new Set([...valid, ...Object.keys(held)]);
    const unknown = asked.find((field) => !names.has(field));

    if (unknown !== undefined) {
        throw new Error(
            `There is no field "${unknown}". The fields are: ${[...names].join(', ')}.`,
        );
    }

    const wanted = new Set(['name', ...asked]);

    return Object.fromEntries(Object.entries(held).filter(([key]) => wanted.has(key)));
}
