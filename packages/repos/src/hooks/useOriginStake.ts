import type { ChangesPending } from '@mandor/ipc';
import type { Origin } from '@mandor/schema';
import { bridge, fireAndForget } from '@mandor/shell';
import { useEffect, useState } from 'react';

/** What an origin that could not be read is said to hold: nothing that can be counted. */
const UNCOUNTED: ChangesPending = { pending: null, workspaces: 0 };

type Held = {
    id: string;
    stake: ChangesPending;
};

/** What emptying or removing the named origin would take; null until it has been read. */
export function useOriginStake(origin: Origin | null): ChangesPending | null {
    const [held, setHeld] = useState<Held | null>(null);
    const id = origin?.id;

    useEffect(() => {
        if (id === undefined) {
            return undefined;
        }

        let asked = true;

        fireAndForget(
            bridge.changes.pending({ id }).then((result) => {
                if (asked) {
                    setHeld({ id, stake: result.ok ? result.value : UNCOUNTED });
                }
            }),
        );

        // A count is read again each time the question is asked: work goes on in between.
        return () => {
            asked = false;
            setHeld(null);
        };
    }, [id]);

    return held !== null && held.id === id ? held.stake : null;
}
