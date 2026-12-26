/**
 * The secret values resolved in this session, kept in main and nowhere else. Every edge that
 * writes outside the process reads this list before writing, which is why it does not cross
 * the bridge: a renderer that could ask for it would be a renderer that can leak it.
 *
 * Module state, like the active origin: one process, one session, one set of secrets. It only
 * grows while the session lasts, so whoever works something out of the values takes in the ones
 * it has not seen; forgetting them starts a list that is another one.
 */
let values: string[] = [];
let held = new Set<string>();

/** Adds what a resolution found. A value already held is not held twice. */
export function rememberSessionSecrets(found: readonly string[]): void {
    for (const value of found) {
        if (!held.has(value)) {
            held.add(value);
            values.push(value);
        }
    }
}

/** The values a script set under names the person marked secret; an empty one hides nothing. */
export function markedSecretValues(
    marked: readonly string[],
    set: Readonly<Record<string, string>>,
): string[] {
    const names = new Set(marked);

    return Object.entries(set)
        .filter(([name, value]) => names.has(name) && value !== '')
        .map(([, value]) => value);
}

/** What every edge of this process has to hide before writing. */
export function sessionSecrets(): readonly string[] {
    return values;
}

export function forgetSessionSecrets(): void {
    values = [];
    held = new Set();
}
