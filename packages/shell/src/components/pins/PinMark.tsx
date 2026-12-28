import { useMessages } from '@mandor/i18n';
import { PinnedIcon } from '@mandor/icons';
import type { PinArea } from '@mandor/ipc';
import { useStore } from 'zustand';

import { pinsStore } from '../../pins/pins-store.js';

type PinMarkProps = { area: PinArea; pinKey: string };

/** The glyph a pinned row carries at its end; the actions of the row come over it. */
export function PinMark({ area, pinKey }: PinMarkProps) {
    const messages = useMessages('shell');
    const pinned = useStore(pinsStore, (state) => state.drawn[area].includes(pinKey));

    if (!pinned) {
        return null;
    }

    return (
        <span
            aria-label={messages('pinned')}
            className="flex shrink-0 items-center text-text-secondary"
            data-part="pin-mark"
            role="img"
        >
            <PinnedIcon size="md" />
        </span>
    );
}
