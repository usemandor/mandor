import { useMessages } from '@mandor/i18n';
import type { LocalEnd } from '@mandor/ipc';

import type { ConnectionMessageEntry } from '../../activity-entry.js';
import { useEntryWords } from '../../hooks/useEntryWords.js';
import { ActivityDetailText } from './ActivityDetailText.js';
import { ActivityLine } from './ActivityLine.js';
import { EntryMark } from './EntryMark.js';

/** What each way of ending says: the result is unknown, or the server had answered. */
const MESSAGE_OF_END = {
    interrupted: 'operationInterrupted',
    lost: 'operationLost',
} as const satisfies Record<LocalEnd, string>;

type LostOperationRowProps = {
    end: LocalEnd;
    entry: ConnectionMessageEntry;
};

/**
 * What the window says of an operation whose socket dropped: before the server answered, it does
 * not know if the server ran it; after, the server had answered and never said it was done. Either
 * way it did not ask again, since a write asked for twice is done twice. It is one more line
 * between the frames, in the gray of the chrome: nothing the server did wrong, and nothing to act
 * on here, because sending it again is the send button's.
 */
export function LostOperationRow({ end, entry }: LostOperationRowProps) {
    const messages = useMessages('connections');
    const { hint } = useEntryWords(entry);

    return (
        <ActivityLine at={entry.at} marks={{ lost: true }} part="activity-row">
            <EntryMark entry={entry} label={hint} />
            <ActivityDetailText ink="note">{messages(MESSAGE_OF_END[end])}</ActivityDetailText>
        </ActivityLine>
    );
}
