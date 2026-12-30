import { useEffect, useState } from 'react';

import type { Language } from '../generated/resources.js';
import { heldMessages, loadMessages, releaseOtherMessages } from '../held-messages.js';

/**
 * The language to draw in: the one asked for once its messages are here, and until then the one
 * that was being drawn, so a change never passes through another language. Nothing is drawn when
 * neither is there: a window loads its language before its first frame.
 */
export function useHeldLanguage(asked: Language): Language | null {
    const ready = heldMessages(asked) !== undefined;
    const [drawn, setDrawn] = useState(() => (ready ? asked : null));
    const [changedFrom, setChangedFrom] = useState<Language | null>(null);

    if (ready && drawn !== asked) {
        setDrawn(asked);
        setChangedFrom(drawn);
    }

    useEffect(() => {
        if (!ready) {
            loadMessages(asked).then(() => {
                setDrawn(asked);
                setChangedFrom(drawn);
            }, reportError);
        }
    }, [asked, drawn, ready]);

    // Only a change lets a language go: a first draw has nothing before it. While another one is on
    // its way nothing is let go, or the one that just arrived could go before it is drawn.
    useEffect(() => {
        if (changedFrom !== null && drawn !== null && drawn === asked) {
            releaseOtherMessages(drawn);
        }
    }, [asked, changedFrom, drawn]);

    return drawn;
}
