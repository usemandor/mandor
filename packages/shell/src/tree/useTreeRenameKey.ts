import { useEffect, useEffectEvent, type RefObject } from 'react';
import { tinykeys } from 'tinykeys';

import { focusedPathOf } from './focused-path.js';

/**
 * Renaming without the menu. F2 is heard on the tree and nowhere else, so it means nothing
 * outside it, and it renames whichever row has the focus: the one the reader is standing on.
 */
export function useTreeRenameKey(
    tree: RefObject<HTMLElement | null>,
    rename: (path: string) => void,
): void {
    const renameRow = useEffectEvent(rename);

    useEffect(() => {
        const element = tree.current;

        if (element === null) {
            return undefined;
        }

        return tinykeys(element, {
            F2: (event: KeyboardEvent) => {
                const path = focusedPathOf(event.target);

                if (path !== null) {
                    event.preventDefault();
                    renameRow(path);
                }
            },
        });
    }, [tree]);
}
