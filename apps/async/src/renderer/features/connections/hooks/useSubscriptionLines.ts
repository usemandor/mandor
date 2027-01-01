import type { SubscriptionEntry } from '@mandor/schema';
import { useState } from 'react';

import {
    blankSubscriptionLine,
    linesOfSubscriptions,
    sameSubscriptions,
    writtenSubscriptions,
    type SubscriptionLine,
} from '../lib/subscription-lines.js';

const NONE: readonly SubscriptionEntry[] = [];

/**
 * The lines of the table of subscriptions. A line with no filter yet lives only here, so while
 * the table is on screen the lines are the truth and what is saved trails them.
 */
export function useSubscriptionLines(
    saved: readonly SubscriptionEntry[] = NONE,
    onWrite: (subscriptions: SubscriptionEntry[]) => void,
) {
    const [editing, setEditing] = useState(() => ({
        lines: linesOfSubscriptions(saved),
        sent: saved,
    }));

    // What is saved moved and these lines are not what moved it: it was written elsewhere.
    if (!sameSubscriptions(editing.sent, saved)) {
        setEditing({ lines: linesOfSubscriptions(saved), sent: saved });
    }

    function change(lines: SubscriptionLine[]): void {
        const written = writtenSubscriptions(lines);

        setEditing({ lines, sent: written });

        if (!sameSubscriptions(written, saved)) {
            onWrite(written);
        }
    }

    return {
        add: () => {
            change([...editing.lines, blankSubscriptionLine()]);
        },
        edit: (id: string, part: Partial<SubscriptionEntry>) => {
            change(
                editing.lines.map((line) =>
                    line.id === id ? { id, entry: { ...line.entry, ...part } } : line,
                ),
            );
        },
        lines: editing.lines,
        remove: (id: string) => {
            change(editing.lines.filter((line) => line.id !== id));
        },
    };
}
