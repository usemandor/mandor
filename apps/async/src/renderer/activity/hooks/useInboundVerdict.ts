import type { ActivityRecord } from '@mandor/ipc';
import { judgeableFrame } from '@mandor/schema';
import { fireAndForget } from '@mandor/shell';
import { useEffect, useState } from 'react';

import {
    inboundVerdictOf,
    judgeInbound,
    NOTHING_JUDGED,
    ROW_JUDGE_LIMIT,
    type InboundVerdict,
} from '../inbound-verdict.js';

/**
 * What an inbound frame owes the schema of the item it pairs with, judged once and remembered:
 * the channel or event it answered names the item, the item names its schema, and the frame
 * either meets it or the verdict lists why not. Frames that pair with nothing —no item, no
 * schema, nothing to judge— stay unjudged: silence, never an invented warning. A frame past
 * `limit` is left alone unless it was already judged.
 */
export function useInboundVerdict(
    entry: { id: string; detail: ActivityRecord },
    limit = ROW_JUDGE_LIMIT,
): InboundVerdict {
    const record = entry.detail;
    // Held with its entry: the dock keeps this hook while the chosen frame changes.
    const [judged, setJudged] = useState<{ id: string; verdict: InboundVerdict }>();

    useEffect(() => {
        if (inboundVerdictOf(entry) !== undefined || !judgeableFrame(record, limit)) {
            return;
        }

        let cancelled = false;

        fireAndForget(
            judgeInbound(entry, record).then((verdict) => {
                // A frame nothing was promised of already reads as it did: no second draw.
                if (!cancelled && verdict !== NOTHING_JUDGED) {
                    setJudged({ id: entry.id, verdict });
                }
            }),
        );

        return () => {
            cancelled = true;
        };
    }, [entry, limit, record]);

    const own = judged?.id === entry.id ? judged.verdict : undefined;

    return inboundVerdictOf(entry) ?? own ?? NOTHING_JUDGED;
}
