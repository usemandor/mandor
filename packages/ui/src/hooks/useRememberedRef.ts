import { useEffect, useMemo, useState } from 'react';

import type { ViewMemory } from '../lib/view-memory.js';
import { useViewMemory } from './useViewMemory.js';

function slotOf<T>(memory: ViewMemory, key: string, start: T): { current: T } {
    return {
        get current() {
            return memory.read(key, start);
        },
        set current(value: T) {
            memory.write(key, value);
        },
    };
}

/** `useRef` for a value, kept as `useRemembered` keeps a state: writing it draws nothing. */
export function useRememberedRef<T>(key: string, start: T): { current: T } {
    const memory = useViewMemory();
    const [first] = useState(() => start);
    const slot = useMemo(() => slotOf(memory, key, first), [first, key, memory]);

    useEffect(() => memory.claim(key), [memory, key]);

    return slot;
}
