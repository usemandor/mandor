import { fireAndForget } from '@mandor/shell';
import { useEffect, type RefObject } from 'react';

import { useCardLeave } from '../../card/hooks/useCardLeave.js';
import { forgetRows } from '../lib/forget-rows.js';
import type { QueueStage } from '../lib/queue-view.js';

const LANDED = new Set(['done'] as const);

/**
 * Lets the queue go once everything is in: the card fades and its rows are forgotten. With
 * something left out, what did get in is forgotten at once: the card lists it no more, and the
 * next import would count it as its own.
 */
export function useQueueLeave(stage: QueueStage): {
    card: RefObject<HTMLElement | null>;
    leaving: boolean;
} {
    useEffect(() => {
        if (stage === 'broken') {
            fireAndForget(forgetRows(LANDED));
        }
    }, [stage]);

    return useCardLeave(stage === 'finished', () => {
        fireAndForget(forgetRows(LANDED));
    });
}
