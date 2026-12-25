import type { Origin } from '@mandor/schema';

/** `Local` first, the others by name, ordered as the language of the interface orders them. */
export function sortOrigins(origins: readonly Origin[], language: string): Origin[] {
    const collator = new Intl.Collator(language);

    return origins.toSorted(
        (one, other) =>
            Number(other.kind === 'local') - Number(one.kind === 'local') ||
            collator.compare(one.name, other.name),
    );
}
