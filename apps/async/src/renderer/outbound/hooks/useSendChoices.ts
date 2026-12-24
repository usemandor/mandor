import { useState } from 'react';

import { onlyLiveTarget } from '../only-live-target.js';
import type { OutboundTarget } from '../outbound-port.js';

type SendChoicesOptions = {
    onSend: (target: OutboundTarget) => void;
    /** Read when the button is pressed, so the list is never a stale copy of what is up. */
    targets: () => OutboundTarget[];
};

type SendChoices = {
    /** What the list offers, or `null` while it is shut. */
    choices: OutboundTarget[] | null;
    /** Shuts the list without sending. */
    close: () => void;
    onOpenChange: (open: boolean) => void;
    /** Sends through the connection picked, and shuts the list. */
    pick: (target: OutboundTarget) => void;
};

/**
 * The choice a send button opens. One live connection is not a choice and takes the send
 * without asking; any other case lists the connections, read again each time the button is
 * pressed. Which one was picked last time is never remembered: it would turn a send into a
 * surprise the day two are up.
 */
export function useSendChoices({ onSend, targets }: SendChoicesOptions): SendChoices {
    const [choices, setChoices] = useState<OutboundTarget[] | null>(null);

    function close(): void {
        setChoices(null);
    }

    function onOpenChange(open: boolean): void {
        if (!open) {
            close();

            return;
        }

        const found = targets();
        const only = onlyLiveTarget(found);

        if (only !== undefined) {
            onSend(only);

            return;
        }

        setChoices(found);
    }

    function pick(target: OutboundTarget): void {
        close();
        onSend(target);
    }

    return { choices, close, onOpenChange, pick };
}
