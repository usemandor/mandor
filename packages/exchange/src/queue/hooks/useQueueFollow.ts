import { useEffect, useEffectEvent, useRef } from 'react';
import { useStore } from 'zustand';

import { importRowsStore } from '../../import/import-rows-store.js';

/**
 * Takes the list after the document being written while nobody moves it. Whoever scrolls or walks
 * it lets it go with what this answers, and it stays where they left it.
 */
export function useQueueFollow(
    ids: readonly string[],
    scrollTo: (index: number) => void,
): () => void {
    const free = useRef(false);
    const running = useStore(importRowsStore, (state) =>
        ids.findIndex((id) => state.byId[id]?.state === 'running'),
    );
    const follow = useEffectEvent((index: number) => {
        if (index !== -1 && !free.current) {
            scrollTo(index);
        }
    });

    useEffect(() => {
        follow(running);
    }, [running]);

    return () => {
        free.current = true;
    };
}
