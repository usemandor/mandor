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
    /** Folds every branch on screen under the top line, or opens them all when all are folded. */
    foldAll: () => void;
    lines: readonly ChoiceLine[];
    needle: string;
    setNeedle: (needle: string) => void;
};

/** Which lines somebody folded, or opened, and nothing of the ones nobody touched. */
type Folds = ReadonlyMap<string, boolean>;

const UNTOUCHED: Folds = new Map();

/**
 * The view of the tree under one top line. It owns what is folded and what is typed in the
 * filter, and nothing of the choice. Both outlive a change of the nodes: a line is found again by
 * its id, and one nobody touched folds as its node asks.
 *
 * What a filter leaves starts all open, so a match is never behind a fold. It folds like the rest,
 * and those folds last as long as what is typed: the ones of the whole tree stand aside meanwhile.
 */
export function useChoiceView(top: ChoiceNode): ChoiceView {
    const [needle, setNeedle] = useState('');
    const [whole, setWhole] = useState(UNTOUCHED);
    const [sought, setSought] = useState(UNTOUCHED);
    const filtering = needle.trim() !== '';
    const children = filterNodes(top.children, needle);
    const folded = filtering ? foldsOf([], sought) : foldsOf(children, whole);
    const setFolds = filtering ? setSought : setWhole;
    const foldable = foldableIds(children);
    const allFolded = foldable.length > 0 && foldable.every((id) => folded.has(id));
    // The top line folds from its own chevron, and «fold all» leaves it as it is.
    const lines = choiceLines([{ ...top, children }], folded);

    return {
        allFolded,
        empty: filtering && children.length === 0,
        fold: (id, expanded) => {
            setFolds((before) => new Map(before).set(id, !expanded));
        },
        foldAll: () => {
            setFolds(
                (before) =>
                    new Map([...before, ...foldable.map((id) => [id, !allFolded] as const)]),
            );
        },
        lines,
        needle,
        setNeedle: (next) => {
            setNeedle(next);
            setSought(UNTOUCHED);
        },
    };
}
