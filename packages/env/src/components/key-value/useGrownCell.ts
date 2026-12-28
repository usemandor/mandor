import { type FocusEvent, type RefObject, useEffect, useRef } from 'react';

const GROWN = 'data-kv-grown';

function grownIn(rows: HTMLElement | null): HTMLElement[] {
    return Array.from(rows?.querySelectorAll<HTMLElement>(`[${GROWN}]`) ?? []);
}

function closeAllBut(held: HTMLElement | null, rows: HTMLElement | null): void {
    for (const cell of grownIn(rows)) {
        if (cell !== held) {
            cell.removeAttribute(GROWN);
        }
    }
}

type GrownCell = {
    onBlur: () => void;
    /**
     * Heard on its way down: the cell is open before its line puts the caret at the end. A line
     * still closed scrolls to that caret, and then Chromium draws it with no ellipsis for good.
     */
    onFocusCapture: (event: FocusEvent<HTMLElement>) => void;
};

/**
 * Opens the cell that holds the focus over all the lines its text takes, and closes it once the
 * focus is gone. A cell left with the pointer closes only when the button is let go: closing
 * moves the rows below, and the press would end on something other than what it started on. A
 * panel the cell opened, like that of a variable, holds the cell open while the focus is in it.
 */
export function useGrownCell(rowsRef: RefObject<HTMLElement | null>): GrownCell {
    const heldRef = useRef<HTMLElement | null>(null);
    const pressedRef = useRef(false);

    useEffect(() => {
        const abort = new AbortController();
        const listened = { capture: true, signal: abort.signal };

        function press(): void {
            pressedRef.current = true;
        }

        // The click comes after the button is let go, and is still to land where it was aimed.
        function letGo(): void {
            pressedRef.current = false;
            setTimeout(() => {
                closeAllBut(heldRef.current, rowsRef.current);
            }, 0);
        }

        document.addEventListener('pointerdown', press, listened);
        document.addEventListener('pointerup', letGo, listened);
        document.addEventListener('pointercancel', letGo, listened);

        return () => {
            abort.abort();
        };
    }, [rowsRef]);

    function settle(): void {
        if (!pressedRef.current) {
            closeAllBut(heldRef.current, rowsRef.current);
        }
    }

    return {
        onBlur: () => {
            heldRef.current = null;
            // The focus may be on its way to a panel of this same cell.
            setTimeout(settle, 0);
        },
        onFocusCapture: ({ target }) => {
            const cell = target.closest<HTMLElement>('[data-kv-cell]');
            // A panel is drawn outside the table, and its focus is still heard here.
            const inPanel = rowsRef.current?.contains(target) === false;

            heldRef.current = inPanel ? (grownIn(rowsRef.current).at(-1) ?? null) : cell;
            cell?.setAttribute(GROWN, '');
            settle();
        },
    };
}
