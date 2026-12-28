/** A file taken from a change as git keeps it, or written from a text made here. */
export type UndoPlan = {
    /** The paths git brings back, all from the change before the one taken back. */
    checkout: Set<string>;
    writes: Map<string, string>;
    deletes: Set<string>;
};

export function emptyPlan(): UndoPlan {
    return { checkout: new Set(), writes: new Map(), deletes: new Set() };
}

/** Every path the plan changes. */
export function plannedPaths(plan: UndoPlan): string[] {
    return [...plan.checkout, ...plan.writes.keys(), ...plan.deletes];
}
