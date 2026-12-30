import type { ModelUsed } from '@mandor/ipc';

/**
 * The things that call one of the doomed components and are not one of them, each one counted
 * once: the same number "Used in" shows for them.
 */
export function usesOutside(
    uses: readonly ModelUsed[],
    models: readonly string[],
    responses: readonly string[] = [],
): number {
    const things = uses
        .filter(({ entity }) => entity.area !== 'model' || !models.includes(entity.name))
        .filter(({ entity }) => entity.area !== 'response' || !responses.includes(entity.name))
        .map(({ entity }) => JSON.stringify(entity));

    return new Set(things).size;
}
