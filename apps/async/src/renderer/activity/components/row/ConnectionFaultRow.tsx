import { useMessages } from '@mandor/i18n';

import type { ConnectionFaultEntry } from '../../activity-entry.js';
import { useEntryWords } from '../../hooks/useEntryWords.js';
import { faultWords } from '../../lib/fault-words.js';
import { ActivityDetailText } from './ActivityDetailText.js';
import { ActivityLine } from './ActivityLine.js';
import { EntryMark } from './EntryMark.js';

type ConnectionFaultRowProps = {
    entry: ConnectionFaultEntry;
};

/**
 * A network failure is one more line of the timeline, not a banner over the panel: it happened
 * at a moment, it sits at that moment among the frames, and it can be read and copied later.
 */
export function ConnectionFaultRow({ entry }: ConnectionFaultRowProps) {
    const errorMessages = useMessages('errors');
    const { hint } = useEntryWords(entry);
    const words = faultWords(errorMessages, entry.detail);
    // What the server said goes first: the row cuts its end, and that part is the particular one.
    const said = entry.detail.answer?.split('\n', 1)[0];
    const line = said === undefined ? words : `${said} · ${words}`;

    return (
        <ActivityLine at={entry.at} part="activity-fault-row">
            <EntryMark entry={entry} label={hint} />
            <ActivityDetailText ink="note">{line}</ActivityDetailText>
        </ActivityLine>
    );
}
