import { useState } from 'react';

import { pickableIds, type ChoiceNode } from '../../choice/lib/choice-state.js';

/**
 * What a person unmarked, and the lines that have been offered unmarked already. Kept this way
 * round, what a format cannot carry is not lost on the way back to one that can.
 */
type Marks = { offered: ReadonlySet<string>; out: ReadonlySet<string> };

const FRESH: Marks = { offered: new Set(), out: new Set() };

/** The marks of one export, over whatever tree is on screen. */
export function useExportMarks(): {
    /** Takes a choice as the unmarked lines of the tree it was made on. */
    mark: (top: ChoiceNode, chosen: ReadonlySet<string>) => void;
    /** Unmarks what starts out, once: what a person marked since stays marked. */
    offer: (startsOut: readonly string[]) => void;
    out: ReadonlySet<string>;
    reset: () => void;
} {
    const [marks, setMarks] = useState(FRESH);

    return {
        mark: (top, chosen) => {
            setMarks(({ offered, out }) => {
                const after = new Set(out);

                for (const id of pickableIds(top)) {
                    if (chosen.has(id)) {
                        after.delete(id);
                    } else {
                        after.add(id);
                    }
                }

                return { offered, out: after };
            });
        },
        offer: (startsOut) => {
            setMarks(({ offered, out }) => {
                const fresh = startsOut.filter((id) => !offered.has(id));

                return {
                    offered: new Set([...offered, ...fresh]),
                    out: new Set([...out, ...fresh]),
                };
            });
        },
        out: marks.out,
        reset: () => {
            setMarks(FRESH);
        },
    };
}
