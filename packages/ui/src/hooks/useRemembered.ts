import {
    useCallback,
    useEffect,
    useReducer,
    useState,
    type Dispatch,
    type SetStateAction,
} from 'react';

import { useViewMemory } from './useViewMemory.js';

function nextDraw(draws: number): number {
    return draws + 1;
}

/**
 * `useState` that outlasts its component while the tab it is drawn in is off screen. The key
 * tells apart everything the tab draws at once. A write reaches whoever shows the key, also the
 * one that draws after the writer is gone.
 */
export function useRemembered<T>(key: string, start: T): [T, Dispatch<SetStateAction<T>>] {
    const memory = useViewMemory();
    const [first] = useState(() => start);
    // Not `useSyncExternalStore`: a state adjusted while drawing has to be writable from there.
    const [, draw] = useReducer(nextDraw, 0);
    const value = memory.read(key, first);
    const set = useCallback(
        (next: SetStateAction<T>) => {
            const current = memory.read(key, first);

            // A state is never itself a function, as in `useState`.
            memory.write(
                key,
                typeof next === 'function' ? (next as (previous: T) => T)(current) : next,
            );
        },
        [first, key, memory],
    );

    useEffect(() => memory.claim(key), [memory, key]);
    useEffect(() => {
        const stop = memory.subscribe(key, draw);

        // Written between the drawing and here, it would go unseen.
        if (memory.read(key, first) !== value) {
            draw();
        }

        return stop;
    }, [first, key, memory, value]);

    return [value, set];
}
