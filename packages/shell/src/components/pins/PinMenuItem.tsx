import { useMessages } from '@mandor/i18n';
import { PinIcon, PinnedIcon } from '@mandor/icons';
import type { PinArea } from '@mandor/ipc';
import { MenuItem } from '@mandor/ui';
import { useStore } from 'zustand';

import { useFailureToast } from '../../hooks/useFailureToast.js';
import { pinsStore } from '../../pins/pins-store.js';
import { writePin } from '../../pins/write-pin.js';

type PinMenuItemProps = {
    area: PinArea;
    /** What a refusal is told about. */
    name: string;
    pinKey: string;
    workspaceId: string;
};

/** The line of a row menu that pins its thing on top of its level, or lets it go. */
export function PinMenuItem({ area, name, pinKey, workspaceId }: PinMenuItemProps) {
    const messages = useMessages('shell');
    const notifyFailure = useFailureToast();
    const pinned = useStore(pinsStore, (state) => state.drawn[area].includes(pinKey));
    const Glyph = pinned ? PinnedIcon : PinIcon;

    return (
        <MenuItem
            onSelect={() => {
                writePin({ workspaceId, area, key: pinKey, pinned: !pinned }, (code) => {
                    notifyFailure(code, name);
                });
            }}
        >
            <Glyph />
            {messages(pinned ? 'unpin' : 'pin')}
        </MenuItem>
    );
}
