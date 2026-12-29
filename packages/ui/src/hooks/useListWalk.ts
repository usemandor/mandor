import { useEffect, useState, type KeyboardEvent } from 'react';

/** How far each arrow moves along the list. */
const STEPS = new Map([
    ['ArrowDown', 1],
    ['ArrowUp', -1],
]);

type ListWalkOptions = {
    /** The line it stands on at the start; the first one when not said. */
    from?: number | undefined;
    /** Told the line it moves to, by an arrow or by whoever walks it there. */
    onWalk?: ((index: number) => void) | undefined;
};

/**
 * A list walked from a field that keeps the focus: the arrows move along it and Enter takes the
 * line they stand on. Each line carries the id `rowId` gives it, and the one stood on stays in
 * view.
 */
export function useListWalk(
    listId: string,
    length: number,
    onPick: (index: number) => void,
    { from = 0, onWalk }: ListWalkOptions = {},
) {
    const [at, setAt] = useState(from);
    const active = Math.min(at, length - 1);

    function rowId(index: number): string {
        return `${listId}-${String(index)}`;
    }

    function walkTo(index: number): void {
        setAt(index);
        onWalk?.(index);
    }

    useEffect(() => {
        document.getElementById(`${listId}-${String(active)}`)?.scrollIntoView({
            block: 'nearest',
        });
    }, [active, listId]);

    return {
        active,
        onKeyDown: (event: KeyboardEvent) => {
            const step = STEPS.get(event.key);

            if (step !== undefined && length > 0) {
                event.preventDefault();
                walkTo((active + step + length) % length);
            }

            if (event.key === 'Enter' && active >= 0) {
                event.preventDefault();
                onPick(active);
            }
        },
        /** Back to the first line, when the lines are others. */
        restart: () => {
            setAt(0);
        },
        rowId,
        walkTo,
    };
}
