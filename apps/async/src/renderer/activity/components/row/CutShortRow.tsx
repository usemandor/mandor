import { useMessages } from '@mandor/i18n';

import type { ConnectionMessageEntry } from '../../activity-entry.js';
import { useEntryWords } from '../../hooks/useEntryWords.js';
import { ActivityDetailText } from './ActivityDetailText.js';
import { ActivityLine } from './ActivityLine.js';
import { cutShortWordOf } from './cut-short-word.js';
import { EntryMark } from './EntryMark.js';

type CutShortRowProps = {
    entry: ConnectionMessageEntry;
};

/**
 * What the connection dropping left undone, in the gray of the chrome, as an operation that lost
 * its socket reads: a send that never left, or an answer nobody will hear. What was written stays
 * in the detail, to be read and sent again.
 */
export function CutShortRow({ entry }: CutShortRowProps) {
    const messages = useMessages('connections');
    const { hint } = useEntryWords(entry);
    const said = cutShortWordOf(entry.detail);

    return (
        <ActivityLine at={entry.at} marks={{ lost: true }} part="activity-row">
            <EntryMark entry={entry} label={hint} />
            <ActivityDetailText ink="note">{messages(said)}</ActivityDetailText>
        </ActivityLine>
    );
}
