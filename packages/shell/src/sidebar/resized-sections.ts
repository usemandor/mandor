/** A section as it stands on screen when its line is taken hold of. */
export type SectionBox = {
    /** Whether it asks for what the others leave. */
    fills: boolean;
    height: number;
    id: string;
    /** Its title and two rows: no drag takes it under this. */
    min: number;
    open: boolean;
};

/**
 * The section that takes what is left of the lateral, and so keeps no height of its own: the one
 * that asks to, or the last open one while that one is folded.
 */
export function fillerOf(sections: readonly { fills: boolean; id: string; open: boolean }[]) {
    const open = sections.filter((section) => section.open);

    return (open.find((section) => section.fills) ?? open.at(-1))?.id;
}

/** The open sections on each side of the line under `line`, the nearest first. */
export function openSidesOf<S extends { open: boolean }>(sections: readonly S[], line: number) {
    return {
        above: sections
            .slice(0, line + 1)
            .filter((section) => section.open)
            .reverse(),
        below: sections.slice(line + 1).filter((section) => section.open),
    };
}

/** Takes `wanted` pixels from the sections, the first one first, none under its minimum. */
function takenFrom(sections: readonly SectionBox[], wanted: number, heights: Map<string, number>) {
    let left = wanted;

    for (const { height, id, min } of sections) {
        const given = Math.min(left, Math.max(0, height - min));

        if (given > 0) {
            heights.set(id, height - given);
            left -= given;
        }
    }

    return wanted - left;
}

/**
 * The heights the line under the section `line` leaves behind once moved `delta` pixels, down
 * when positive. The nearest open section on the side it moves away from grows with what the
 * others give up. Only the sections that changed are named, and never the one that fills.
 */
export function resizedSections(
    boxes: readonly SectionBox[],
    line: number,
    delta: number,
): Record<string, number> {
    const { above, below } = openSidesOf(boxes, line);
    const [growing, giving] = delta > 0 ? [above, below] : [below, above];
    const [grower] = growing;
    const heights = new Map<string, number>();

    if (grower === undefined) {
        return {};
    }

    const taken = takenFrom(giving, Math.abs(delta), heights);

    if (taken > 0) {
        heights.set(grower.id, grower.height + taken);
    }

    heights.delete(fillerOf(boxes) ?? '');

    return Object.fromEntries([...heights].map(([id, height]) => [id, Math.round(height)]));
}
