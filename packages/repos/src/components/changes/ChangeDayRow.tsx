import { useMessages } from '@mandor/i18n';
import { ChangePointIcon } from '@mandor/icons';

import type { TimelineEntry } from '../../lib/change-days.js';

type ChangeDayRowProps = { entry: Extract<TimelineEntry, { kind: 'day' }> };

/** The day the changes under it were made in. */
export function ChangeDayRow({ entry }: ChangeDayRowProps) {
    const messages = useMessages('changes');
    const { day, near } = entry;

    return (
        <div
            className="flex h-row min-w-0 items-center gap-gap-icon-text px-pad-control text-xs text-text-secondary"
            data-part="change-day-row"
            role="presentation"
        >
            <ChangePointIcon size="sm" />
            <span className="min-w-0 truncate">
                {near === null ? day : messages(near, { day })}
            </span>
        </div>
    );
}
