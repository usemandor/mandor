import type { HttpResponse } from '@mandor/schema';
import { useLayoutEffect, useState } from 'react';
import { useStore } from 'zustand';

import { liveStore } from '../lib/live-store.js';

/** How often the running time of an answer on its way is read again. */
const TICK_MS = 500;

/**
 * The answer of a send still arriving, drawn as any other: the head it came with, the time that
 * has gone by and what its body has weighed so far. Nothing until it says it brings events.
 */
export function useArrivingResponse(sendId: string): HttpResponse | undefined {
    const run = useStore(liveStore, (state) => state.runs[sendId]);
    const [now, setNow] = useState(() => performance.now());
    const heard = run?.head !== undefined;

    useLayoutEffect(() => {
        if (!heard) {
            return undefined;
        }

        const read = (): void => {
            setNow(performance.now());
        };

        const clock = setInterval(read, TICK_MS);

        // The head may come long after this view did: what has gone by is read before it paints.
        read();

        return () => {
            clearInterval(clock);
        };
    }, [heard]);

    if (run?.head === undefined) {
        return undefined;
    }

    const { head, startedAt, transferredBytes } = run;

    return {
        ...head,
        timings: { ...head.timings, totalMs: Math.max(0, Math.round(now - startedAt)) },
        sizes: { ...head.sizes, transferredBytes, bodyBytes: transferredBytes },
    };
}
