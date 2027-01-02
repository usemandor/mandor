import { useRemembered } from '@mandor/ui';
import { useCallback, useMemo, useState } from 'react';

import type { EventChoice } from '../lib/event-choice.js';
import type { EventSource } from '../lib/event-source.js';
import type { HeardEvent } from '../lib/heard-events.js';

type Opened = { answer: string | undefined; event: HeardEvent };

type OpenedEvent = {
    choice: EventChoice;
    close: () => void;
    /** What to draw: the event opened of this answer and whose it is, while its list is on screen. */
    opened: { event: HeardEvent; source: EventSource } | undefined;
};

/**
 * The event of an answer the reader opened. It is held whole, not by its place alone: a long
 * stream lets its oldest go while one is being read. It belongs to its answer, so the next send
 * starts with nothing open.
 */
export function useEventChoice(answer: string | undefined): OpenedEvent {
    const [held, setHeld] = useRemembered<Opened | null>('event-open', null);
    const [listed, setListed] = useState<EventSource | null>(null);
    const chosen = held?.answer === answer ? held?.event : undefined;
    const choose = useCallback(
        (event: HeardEvent) => {
            setHeld(chosen?.seq === event.seq ? null : { answer, event });
        },
        [answer, chosen, setHeld],
    );
    const choice = useMemo(() => ({ chosen, choose, setListed }), [chosen, choose]);

    return {
        choice,
        close: () => {
            setHeld(null);
        },
        opened:
            listed === null || chosen === undefined ? undefined : { event: chosen, source: listed },
    };
}
