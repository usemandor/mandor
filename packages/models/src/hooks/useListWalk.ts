import { useEffect, useState, type KeyboardEvent } from 'react';

/** How far each arrow moves along the list. */
const STEPS = new Map([
    ['ArrowDown', 1],
    ['ArrowUp', -1],
]);

/**
 * A list walked from a field that keeps the focus: the arrows move along it and Enter takes the
 * line they stand on. Each line carries the id `rowId` gives it, and the one stood on stays in
 * view.
 */
export function useListWalk(listId: string, length: number, onPick: (index: number) => void) {
    const [at, setAt] = useState(0);
    const active = Math.min(at, length - 1);

    function rowId(index: number): string {
        return `${listId}-${String(index)}`;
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
                setAt((active + step + length) % length);
            }

            if (event.key === 'Enter' && active >= 0) {
                event.preventDefault();
                onPick(active);
            }
        },
        restart: () => {
            setAt(0);
        },
        rowId,
    };
}
