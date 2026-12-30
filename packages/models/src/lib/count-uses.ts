import type { UseGroup } from './model-use-groups.js';

/** How many things use the model: the number beside the name of the list. */
export function countUses(groups: readonly UseGroup[]): number {
    return groups.reduce((total, group) => total + group.lines.length, 0);
}
