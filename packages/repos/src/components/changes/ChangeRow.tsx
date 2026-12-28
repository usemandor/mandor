import { useLanguage, useMessages } from '@mandor/i18n';
import type { ChangeSummary } from '@mandor/ipc';
import { ArrowOutboundIcon } from '@mandor/icons';
import { ListRow, RowLabel } from '@mandor/ui';
import { memo } from 'react';

import { useViewedOrigin } from '../../hooks/useViewedOrigin.js';
import { changeTitleOf } from '../../lib/change-title.js';
import { changesPageStore } from '../../lib/changes-page-store.js';
import { ChangeAuthor } from './ChangeAuthor.js';
import { ChangeDot } from './ChangeDot.js';

type ChangeRowProps = { change: ChangeSummary; selected: boolean };

/** One change of the timeline: what it did, who made it and when. */
export const ChangeRow = memo(function ChangeRow({ change, selected }: ChangeRowProps) {
    const messages = useMessages('changes');
    const language = useLanguage();
    const origin = useViewedOrigin();
    const time = new Intl.DateTimeFormat(language, { timeStyle: 'short' }).format(
        new Date(change.at),
    );

    return (
        <ListRow
            density="pair"
            onSelect={() => {
                changesPageStore.getState().select(change.id);
            }}
            selected={selected}
        >
            <ChangeDot selected={selected} />
            <span className="flex min-w-0 flex-1 flex-col">
                <span className="flex min-w-0 items-center font-medium">
                    <RowLabel>{changeTitleOf(messages, change.title, origin.name)}</RowLabel>
                </span>
                <span className="flex min-w-0 items-center gap-gap-tight text-xs text-text-secondary">
                    <ChangeAuthor author={change.author} mine={change.mine} />
                    <span className="shrink-0 tabular-nums">{time}</span>
                </span>
            </span>
            <UnsyncedMark unsynced={change.unsynced} />
        </ListRow>
    );
});

function UnsyncedMark({ unsynced }: { unsynced: boolean }) {
    const messages = useMessages('changes');

    if (!unsynced) {
        return null;
    }

    return (
        <span
            aria-label={messages('unsynced')}
            className="flex shrink-0 items-center text-text-secondary"
            role="img"
            title={messages('unsynced')}
        >
            <ArrowOutboundIcon size="sm" />
        </span>
    );
}
