import { descendantIdsOf, parentIndexOf, type TreeLine } from './tree-line.js';

/** The guide kept in sight: the lines it runs beside, and the level of the folder it hangs from. */
export type ActiveGuide = { first: number; last: number; level: number };

/** What says which line the reader chose: the one with the focus, what is taken, what is followed. */
type Choice = {
    focused: string | null;
    followed: string | null | undefined;
    taken: ReadonlySet<string>;
};

/** One line stands for the choice: two guides at once would say nothing about either. */
function chosenIndexOf(lines: readonly TreeLine[], { focused, followed, taken }: Choice): number {
    const lead = lines.findIndex((line) => line.id === focused && taken.has(line.id));

    if (lead >= 0) {
        return lead;
    }

    const first = lines.findIndex((line) => taken.has(line.id));

    if (first >= 0) {
        return first;
    }

    return lines.findIndex((line) => line.id === followed);
}

/** The guide of the folder that holds the chosen line, or null where no folder holds it. */
export function activeGuideOf(lines: readonly TreeLine[], choice: Choice): ActiveGuide | null {
    const parent = parentIndexOf(lines, chosenIndexOf(lines, choice));
    const folder = lines[parent];

    if (folder === undefined) {
        return null;
    }

    return {
        first: parent + 1,
        last: parent + descendantIdsOf(lines, parent).length,
        level: folder.level,
    };
}

/** The column of the active guide for one line, or undefined for a line it does not run beside. */
export function guideAt(guide: ActiveGuide | null, index: number): string | undefined {
    if (guide === null || index < guide.first || index > guide.last) {
        return undefined;
    }

    return String(guide.level);
}
