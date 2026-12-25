/** What a value, or the whole list, may be written as: filled the first time it is asked for. */
export type Spellings = {
    hidden?: readonly string[] | undefined;
    echoed?: readonly string[] | undefined;
};

/** What is made of all the values held: made again once a value joins them. */
type OfAll = Spellings & { values?: readonly string[] | undefined };

/**
 * The secret values resolved in this session, kept in main and nowhere else. Every edge that
 * writes outside the process reads this list before writing, which is why it does not cross
 * the bridge: a renderer that could ask for it would be a renderer that can leak it.
 *
 * Module state, like the active origin: one process, one session, one set of secrets. It only
 * grows while the session lasts, and every message to the window reads it: what is worked out of
 * a value is kept beside it, so it goes when the value does.
 */
let resolved = new Map<string, Spellings>();
let ofAll: OfAll = {};

/** Adds what a resolution found. A value already held is not held twice. */
export function rememberSessionSecrets(values: readonly string[]): void {
    for (const value of values) {
        if (!resolved.has(value)) {
            resolved.set(value, {});
            ofAll = {};
        }
    }
}

/** The values a script set under names the person marked secret; an empty one hides nothing. */
export function markedSecretValues(
    marked: readonly string[],
    values: Readonly<Record<string, string>>,
): string[] {
    const names = new Set(marked);

    return Object.entries(values)
        .filter(([name, value]) => names.has(name) && value !== '')
        .map(([, value]) => value);
}

/** What every edge of this process has to hide before writing. */
export function sessionSecrets(): readonly string[] {
    ofAll.values ??= [...resolved.keys()];

    return ofAll.values;
}

/** Where `session-spellings` keeps what it works out: by value, and for all of them. */
export function sessionSpellingsKept(): {
    each: ReadonlyMap<string, Spellings>;
    all: Spellings;
} {
    return { each: resolved, all: ofAll };
}

export function forgetSessionSecrets(): void {
    resolved = new Map();
    ofAll = {};
}
