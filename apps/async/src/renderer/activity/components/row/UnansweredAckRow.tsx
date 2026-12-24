import { formatDuration, useLanguage, useMessages } from '@mandor/i18n';

import type { ConnectionMessageEntry } from '../../activity-entry.js';
import { useEntryWords } from '../../hooks/useEntryWords.js';
import { ActivityDetailText } from './ActivityDetailText.js';
import { ActivityLine } from './ActivityLine.js';
import { EntryMark } from './EntryMark.js';

type UnansweredAckRowProps = {
    entry: ConnectionMessageEntry;
};

/** The close of a wait that ran out: how long it was, and no weight, since nothing arrived. */
export function UnansweredAckRow({ entry }: UnansweredAckRowProps) {
    const messages = useMessages('connections');
    const language = useLanguage();
    const { hint } = useEntryWords(entry);
    const time = formatDuration(entry.detail.elapsedMs ?? 0, language, 0);

    return (
        <ActivityLine at={entry.at} part="activity-row">
            <EntryMark entry={entry} label={hint} />
            <ActivityDetailText ink="note">{messages('noReplyAfter', { time })}</ActivityDetailText>
        </ActivityLine>
    );
}
