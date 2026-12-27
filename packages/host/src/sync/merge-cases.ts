import type { MergeTrees, TreeBlobs } from '@mandor/git';
import { entityOfPath } from '@mandor/store-fs';

/** A file as one side holds it: where it is there and the id of its content. */
export type Held = { path: string; id: string };

/** One file of the merge: the place it ends in and what each side holds of it. */
export type MergeCase = {
    path: string;
    base?: Held;
    ours?: Held;
    theirs?: Held;
};

const SIDES = ['base', 'ours', 'theirs'] as const;

function casesByPlace(trees: MergeTrees, place: (path: string) => string): MergeCase[] {
    const cases = new Map<string, MergeCase>();

    for (const side of SIDES) {
        const tree: TreeBlobs = trees[side];

        for (const [path, id] of tree) {
            const wanted = place(path);
            // Two files of one side never share a place: the second one stays where it is.
            const key = cases.get(wanted)?.[side] === undefined ? wanted : path;

            cases.set(key, { ...(cases.get(key) ?? { path: key }), [side]: { path, id } });
        }
    }

    return [...cases.values()];
}

/** Whether a side did something to the file: wrote it, deleted it or took it elsewhere. */
function touched(side: Held | undefined, base: Held | undefined): boolean {
    return side?.id !== base?.id || side?.path !== base?.path;
}

function moved(side: Held | undefined, base: Held | undefined): boolean {
    return side !== undefined && base !== undefined && side.path !== base.path;
}

/**
 * A file of the work each side wrote differently. Git joins it by lines, which can leave what
 * neither side wrote: a row both moved would be there twice.
 */
function bothWrote({ path, base, ours, theirs }: MergeCase): boolean {
    const written = [ours, theirs].every((side) => side !== undefined && side.id !== base?.id);

    return written && ours?.id !== theirs?.id && entityOfPath(path) !== null;
}

/** Whether what git left for this file is not the answer: then the merge decides it itself. */
function needsAnswer(each: MergeCase, conflicted: ReadonlySet<string>): boolean {
    const { path, base, ours, theirs } = each;
    const clashed = SIDES.some((side) => conflicted.has(each[side]?.path ?? ''));
    // Something written where the file no longer goes has to be taken to where it does.
    const astray = [ours, theirs].some(
        (side) => side !== undefined && side.path !== path && touched(side, base),
    );
    const bothOverAMove =
        touched(ours, base) && touched(theirs, base) && (moved(ours, base) || moved(theirs, base));

    return clashed || astray || bothOverAMove || bothWrote(each);
}

/** The files of an open merge that are still to be decided, each with its place. */
export function mergeCases(
    trees: MergeTrees,
    place: (path: string) => string,
    conflicted: readonly string[],
): MergeCase[] {
    const clashes = new Set(conflicted);

    return casesByPlace(trees, place).filter((each) => needsAnswer(each, clashes));
}
