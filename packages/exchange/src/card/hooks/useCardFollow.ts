import { useEffect, useEffectEvent, useRef } from 'react';

/**
 * Takes the list after the row being written while nobody moves it. Whoever scrolls or walks it
 * lets it go with what this answers, and it stays where they left it.
 */
export function useCardFollow(running: number, scrollTo: (index: number) => void): () => void {
    const free = useRef(false);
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
