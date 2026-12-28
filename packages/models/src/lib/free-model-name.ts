/**
 * `base`, numbered when a model already wears it. Names are told apart without their case, as the
 * disk tells their files, and a number joins with a dash: a name takes no space.
 */
export function freeModelName(base: string, taken: readonly string[]): string {
    const worn = new Set(taken.map((name) => name.toLowerCase()));

    if (!worn.has(base.toLowerCase())) {
        return base;
    }

    let next = 2;

    while (worn.has(`${base}-${String(next)}`.toLowerCase())) {
        next += 1;
    }

    return `${base}-${String(next)}`;
}
