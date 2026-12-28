import type { ActivityRecord } from '@mandor/ipc';
import { judgeableFrame } from '@mandor/schema';
import { fireAndForget } from '@mandor/shell';
import { useEffect, useState } from 'react';

import {
    inboundVerdictOf,
    judgeInbound,
    NOTHING_JUDGED,
    type InboundVerdict,
} from '../inbound-verdict.js';

/**
 * What an inbound frame owes the schema of the item it pairs with, judged once and remembered:
 * the channel or event it answered names the item, the item names its schema, and the frame
 * either meets it or the verdict lists why not. Frames that pair with nothing —no item, no
 * schema, nothing that parses— stay unjudged: silence, never an invented warning.
 */
export function useInboundVerdict(entry: { id: string; detail: ActivityRecord }): InboundVerdict {
    const record = entry.detail;
    const [judged, setJudged] = useState<InboundVerdict | undefined>(() => inboundVerdictOf(entry));

    useEffect(() => {
        if (!judgeableFrame(record)) {
            return;
        }

        let cancelled = false;

        fireAndForget(
            judgeInbound(entry, record).then((verdict) => {
                if (!cancelled) {
                    setJudged(verdict);
                }
            }),
        );

        return () => {
            cancelled = true;
        };
    }, [entry, record]);

    return judged ?? NOTHING_JUDGED;
}
