import { useMessages } from '@mandor/i18n';
import { IconButton } from '@mandor/ui';

import { restoreSectionLayout } from '../../sidebar/section-layout.js';

/** Puts the sections back in the order, the heights and the folding the app ships with. */
export function RestoreLayoutButton() {
    const messages = useMessages('shell');

    return (
        <IconButton
            icon="discard"
            iconSize="sm"
            label={messages('restoreLayout')}
            onClick={restoreSectionLayout}
        />
    );
}
