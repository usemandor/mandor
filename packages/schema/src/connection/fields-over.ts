/**
 * Each field of `fallback`, unless `saved` decided it. What was saved comes from disk: a field
 * kept empty, or one the group no longer has, falls away.
 */
export function fieldsOver<V extends object>(
    saved: { [K in keyof V]?: V[K] | undefined } | undefined,
    fallback: V,
): V {
    const kept = Object.entries(saved ?? {}).filter(
        ([key, value]: [string, unknown]) =>
            Object.hasOwn(fallback, key) && value !== undefined && value !== null,
    );

    return { ...fallback, ...Object.fromEntries(kept) };
}
