import type { ConnectionStatusEntry } from '../../activity-entry.js';
import { useEntryWords } from '../../hooks/useEntryWords.js';
import { ActivityDetailText } from './ActivityDetailText.js';
import { ActivityLine } from './ActivityLine.js';
import { EntryMark } from './EntryMark.js';

type ConnectionStatusRowProps = {
    entry: ConnectionStatusEntry;
};

/**
 * The socket coming up or going down, as one more line of the timeline: it happened at a moment
 * and sits there among the frames, so what the connection moved reads between its two ends.
 */
export function ConnectionStatusRow({ entry }: ConnectionStatusRowProps) {
    const { facts, hint, title } = useEntryWords(entry);

    return (
        <ActivityLine at={entry.at} part="activity-status-row">
            <EntryMark entry={entry} label={hint} />
            <ActivityDetailText ink="note">{[title, ...facts].join(' · ')}</ActivityDetailText>
        </ActivityLine>
    );
}
