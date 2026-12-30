import { useEffect, useRef } from 'react';

const ROW = '[role="treeitem"]';

/** Where a field stands: its row, the tree around it and which of its lines the row is. */
type Place = { index: number; row: HTMLElement; tree: Element };

function placeOf(field: Element): Place | null {
    const row = field.closest<HTMLElement>(ROW);
    const tree = row?.closest('[role="tree"]');

    if (row === null || tree === null || tree === undefined) {
        return null;
    }

    return { index: [...tree.querySelectorAll(ROW)].indexOf(row), row, tree };
}

/** The row, or the line that stands in its place when the change took the row with it. */
function lineAt({ index, row, tree }: Place): HTMLElement | undefined {
    const lines = [...tree.querySelectorAll<HTMLElement>(ROW)];

    return row.isConnected ? row : (lines[index] ?? lines.at(-1));
}

export type RowFocusReturn = {
    /** The field is being left by the pointer or the tabulator: the focus is already elsewhere. */
    forget: () => void;
    /** A key is about to close the field. */
    keep: (field: Element) => void;
};

/**
 * Gives the focus back to the row of a tree whose field a key closed, so that the arrows go on
 * from there. What the closing itself focused, such as a tab it opened, keeps the focus.
 */
export function useRowFocusReturn(): RowFocusReturn {
    const place = useRef<Place | null>(null);

    useEffect(
        () => () => {
            const focused = document.activeElement;

            if (place.current !== null && (focused === null || focused === document.body)) {
                lineAt(place.current)?.focus();
            }
        },
        [],
    );

    return {
        forget: () => {
            place.current = null;
        },
        keep: (field) => {
            place.current = placeOf(field);
        },
    };
}
