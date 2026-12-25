import { useState } from 'react';

import {
    choiceLines,
    filterNodes,
    foldableIds,
    foldsOf,
    type ChoiceLine,
} from '../lib/choice-lines.js';
import type { ChoiceNode } from '../lib/choice-state.js';

/** How a choice tree is being looked at: what narrows it and what of it is folded. */
export type ChoiceView = {
    allFolded: boolean;
    /** Something is typed and no node goes by it. */
    empty: boolean;
    fold: (id: string, expanded: boolean) => void;
    /** Folds every branch under the top line, or opens them all when they are all folded. */
    foldAll: () => void;
    lines: readonly ChoiceLine[];
    needle: string;
    setNeedle: (needle: string) => void;
};

/** What a filter shows: every branch open, so a match is never behind a fold. */
const OPEN: ReadonlySet<string> = new Set();

/**
 * The view of the tree under one top line. It owns what is folded and what is typed in the
 * filter, and nothing of the choice. Both outlive a change of the nodes: a line is found again by
 * its id, and one nobody touched folds as its node asks.
 */
export function useChoiceView(top: ChoiceNode): ChoiceView {
    const [needle, setNeedle] = useState('');
    const [changed, setChanged] = useState<ReadonlyMap<string, boolean>>(new Map());
    const filtering = needle.trim() !== '';
    const folded = foldsOf(top.children, changed);
    const foldable = foldableIds(top.children);
    const allFolded = foldable.length > 0 && foldable.every((id) => folded.has(id));
    const children = filterNodes(top.children, needle);
    // The top line folds from its own chevron, and «fold all» leaves it as it is.
    const lines = choiceLines([{ ...top, children }], filtering ? OPEN : folded);

    return {
        allFolded,
        empty: filtering && children.length === 0,
        fold: (id, expanded) => {
            // While filtering everything is open: there is nothing to fold.
            if (!filtering) {
                setChanged((before) => new Map(before).set(id, !expanded));
            }
        },
        foldAll: () => {
            setChanged(
                (before) =>
                    new Map([...before, ...foldable.map((id) => [id, !allFolded] as const)]),
            );
        },
        lines,
        needle,
        setNeedle,
    };
}
