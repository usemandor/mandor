import { useMessages } from '@mandor/i18n';

import type { ConnectionScriptEntry } from '../../activity-entry.js';
import { useEntryWords } from '../../hooks/useEntryWords.js';
import { scriptNoteFigures } from '../../lib/script-note-words.js';
import { ActivityDetailText } from './ActivityDetailText.js';
import { ActivityLine } from './ActivityLine.js';
import { EntryMark } from './EntryMark.js';

type ConnectionScriptRowProps = {
    entry: ConnectionScriptEntry;
};

/**
 * What the scripts of the connection said at one moment, as one quiet line among the frames: the
 * moment and its figures. What they wrote is in the console, and the dock says the rest.
 */
export function ConnectionScriptRow({ entry }: ConnectionScriptRowProps) {
    const labels = useMessages('connections');
    const { hint } = useEntryWords(entry);

    return (
        <ActivityLine at={entry.at} part="activity-script-row">
            <EntryMark entry={entry} label={hint} />
            <ActivityDetailText ink="note">
                {scriptNoteFigures(entry.detail, labels)}
            </ActivityDetailText>
        </ActivityLine>
    );
}
