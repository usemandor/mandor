import type { ConnectionMessageEntry } from '../../activity-entry.js';
import { useEntryWords } from '../../hooks/useEntryWords.js';
import { ActivityDetailText } from './ActivityDetailText.js';
import { ActivityLine } from './ActivityLine.js';
import { EntryMark } from './EntryMark.js';

type BrokerNoteRowProps = {
    entry: ConnectionMessageEntry;
};

/** What is said of a subscription, of the connection or of a call, in the gray of the chrome. */
export function BrokerNoteRow({ entry }: BrokerNoteRowProps) {
    const { hint } = useEntryWords(entry);

    return (
        <ActivityLine at={entry.at} part="activity-row">
            <EntryMark entry={entry} label={hint} />
            <ActivityDetailText ink="note" part="activity-preview">
                {hint}
            </ActivityDetailText>
        </ActivityLine>
    );
}
