import { useCallback, useEffect, useEffectEvent, useRef, useState, type RefCallback } from 'react';

/** How long the card stays once there is nothing left to do. */
const LINGER_MS = 900;
/** How long it takes to fade, as the notices do. */
const LEAVE_MS = 200;

/**
 * Whether someone is on a card, with the keyboard or with a pointer that came to it. A card comes
 * out under the button that was just pressed: a pointer that has not moved since is not on it, and
 * the browser says it is, so what counts is that it moves.
 */
function useAttended(): { attended: () => boolean; card: RefCallback<HTMLElement> } {
    const held = useRef<HTMLElement>(null);
    const came = useRef(false);

    const card = useCallback((element: HTMLElement) => {
        function move({ movementX, movementY }: PointerEvent): void {
            came.current ||= movementX !== 0 || movementY !== 0;
        }

        function leave(): void {
            came.current = false;
        }

        held.current = element;
        element.addEventListener('pointermove', move);
        element.addEventListener('pointerleave', leave);

        return () => {
            held.current = null;
            came.current = false;
            element.removeEventListener('pointermove', move);
            element.removeEventListener('pointerleave', leave);
        };
    }, []);

    return {
        attended: () => came.current || held.current?.contains(document.activeElement) === true,
        card,
    };
}

/**
 * Lets a card go once it has ended: it fades and `onGone` forgets what it showed. While someone is
 * on it, it waits.
 */
export function useCardLeave(
    ended: boolean,
    onGone: () => void,
): { card: RefCallback<HTMLElement>; leaving: boolean } {
    const { attended, card } = useAttended();
    const [leaving, setLeaving] = useState(false);
    const gone = useEffectEvent(onGone);
    const isAttended = useEffectEvent(attended);

    // Something new was sent while the card was going.
    if (leaving && !ended) {
        setLeaving(false);
    }

    useEffect(() => {
        if (!ended) {
            return undefined;
        }

        const timer = setInterval(() => {
            if (!isAttended()) {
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
