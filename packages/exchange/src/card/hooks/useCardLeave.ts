import { useEffect, useEffectEvent, useRef, useState, type RefObject } from 'react';

/** How long the card stays once there is nothing left to do. */
const LINGER_MS = 900;
/** How long it takes to fade, as the notices do. */
const LEAVE_MS = 200;

/** Whether someone is on the card, with the pointer or with the keyboard. */
function attended(card: HTMLElement | null): boolean {
    return card !== null && (card.matches(':hover') || card.contains(document.activeElement));
}

/**
 * Lets a card go once it has ended: it fades and `onGone` forgets what it showed. While the
 * pointer or the focus is on it, it waits.
 */
export function useCardLeave(
    ended: boolean,
    onGone: () => void,
): { card: RefObject<HTMLElement | null>; leaving: boolean } {
    const card = useRef<HTMLElement>(null);
    const [leaving, setLeaving] = useState(false);
    const gone = useEffectEvent(onGone);

    // Something new was sent while the card was going.
    if (leaving && !ended) {
        setLeaving(false);
    }

    useEffect(() => {
        if (!ended) {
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
    }, [ended]);

    useEffect(() => {
        if (!leaving) {
            return undefined;
        }

        const timer = setTimeout(() => {
            gone();
        }, LEAVE_MS);

        return () => {
            clearTimeout(timer);
        };
    }, [leaving]);

    return { card, leaving };
}
