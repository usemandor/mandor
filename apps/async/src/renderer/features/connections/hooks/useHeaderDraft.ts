import type { RequestLine } from '@mandor/schema';
import { useEffect, useEffectEvent, useState } from 'react';

const NONE: readonly RequestLine[] = [];

/** What the lines say: a blank one, which every table of pairs ends in, says nothing. */
function saidBy(lines: readonly RequestLine[]): string {
    return JSON.stringify(lines.filter((line) => line.key !== '' || line.value !== ''));
}

/**
 * Headers being written in a panel that saves them once, as it leaves, and only if they say
 * something else than when it opened. Saving as they are typed asks the broker again at every
 * key, with half a selector it may drop the connection over.
 */
export function useHeaderDraft(
    headers: readonly RequestLine[] = NONE,
    onSave: (headers: RequestLine[]) => void,
) {
    const [opened] = useState(headers);
    const [draft, setDraft] = useState(headers);
    const leave = useEffectEvent(() => {
        if (saidBy(draft) !== saidBy(opened)) {
            onSave([...draft]);
        }
    });

    // Once for the life of the panel: Escape, a press outside, its button and the dialog
    // closing all take it down.
    useEffect(
        () => () => {
            leave();
        },
        [],
    );

    return [draft, setDraft] as const;
}
