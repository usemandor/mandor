/** The smallest of the limits that are set; none set, no limit. */
export function tightest(...limits: readonly (number | undefined)[]): number | undefined {
    const set = limits.filter((limit) => limit !== undefined);

    return set.length === 0 ? undefined : Math.min(...set);
}
