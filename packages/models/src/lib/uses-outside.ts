import type { ModelUsed } from '@mandor/ipc';

/**
 * The things that call one of `names` and are not one of those models, each one counted once: the
 * same number "Used in" shows for them.
 */
export function usesOutside(uses: readonly ModelUsed[], names: readonly string[]): number {
    const things = uses
        .filter(({ entity }) => entity.area !== 'model' || !names.includes(entity.name))
        .map(({ entity }) => JSON.stringify(entity));

    return new Set(things).size;
}
