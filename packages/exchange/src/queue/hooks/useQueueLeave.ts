import { fireAndForget } from '@mandor/shell';
import { useEffect, useRef, useState, type RefObject } from 'react';

import { forgetRows } from '../lib/forget-rows.js';

/** How long the card stays once everything is in. */
const LINGER_MS = 900;
/** How long it takes to fade, as the notices do. */
const LEAVE_MS = 200;

const LANDED = new Set(['done'] as const);

/** Whether someone is on the card, with the pointer or with the keyboard. */
function attended(card: HTMLElement | null): boolean {
    return card !== null && (card.matches(':hover') || card.contains(document.activeElement));
}

/**
 * Lets the queue go once everything is in: the card fades and its rows are forgotten. While the
 * pointer or the focus is on it, it waits.
 */
export function useQueueLeave(finished: boolean): {
    card: RefObject<HTMLElement | null>;
    leaving: boolean;
} {
    const card = useRef<HTMLElement>(null);
    const [leaving, setLeaving] = useState(false);

    // Something new was sent while the card was going.
    if (leaving && !finished) {
        setLeaving(false);
    }

    useEffect(() => {
        if (!finished) {
            return undefined;
        }

        const timer = setInterval(() => {
            if (!attended(card.current)) {
                clearInterval(timer);
                setLeaving(true);
            }
        }, LINGER_MS);

        return () => {
            clearInterval(timer);
        };
    }, [finished]);

    useEffect(() => {
        if (!leaving) {
            return undefined;
        }

        const timer = setTimeout(() => {
            fireAndForget(forgetRows(LANDED));
        }, LEAVE_MS);

        return () => {
            clearTimeout(timer);
        };
    }, [leaving]);

    return { card, leaving };
}
