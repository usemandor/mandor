import { localEndOf } from '@mandor/ipc';
import { memo } from 'react';

import type { ConnectionMessageEntry } from '../../activity-entry.js';
import { useEntryWords } from '../../hooks/useEntryWords.js';
import { useUnmetReason } from '../../hooks/useUnmetReason.js';
import { messagePreview } from '../../lib/message-preview.js';
import { ActivityDetailText } from './ActivityDetailText.js';
import { ActivityLine } from './ActivityLine.js';
import { CutShortRow } from './CutShortRow.js';
import { EntryMark } from './EntryMark.js';
import { LostOperationRow } from './LostOperationRow.js';
import { UnansweredAckRow } from './UnansweredAckRow.js';

type ConnectionMessageRowProps = {
    entry: ConnectionMessageEntry;
};

/** One message of the timeline, drawn by what it is: what the app says of a frame has no payload. */
export const ConnectionMessageRow = memo(function ConnectionMessageRow({
    entry,
}: ConnectionMessageRowProps) {
    const end = localEndOf(entry.detail);
    const { lost, timedOut, unsent } = entry.detail;

    if (end !== undefined) {
        return <LostOperationRow end={end} entry={entry} />;
    }

    if (unsent === true || lost === true) {
        return <CutShortRow entry={entry} />;
    }

    if (timedOut === true) {
        return <UnansweredAckRow entry={entry} />;
    }

    return <FrameRow entry={entry} />;
});

/** A frame reads as its payload; one that carried none reads as its event. */
function FrameRow({ entry }: ConnectionMessageRowProps) {
    const record = entry.detail;
    const { hint, name } = useEntryWords(entry);
    const unmet = useUnmetReason(entry);
    const preview = messagePreview(record);
    const bare = preview === '';

    return (
        <ActivityLine
            at={entry.at}
            bytes={entry.bytes}
            marks={{
                direction: record.direction,
                reply: record.replyTo === undefined ? undefined : true,
            }}
            part="activity-row"
        >
            <EntryMark entry={entry} label={hint} />
            <ActivityDetailText
                ink={bare ? 'note' : 'message'}
                part="activity-preview"
                unmet={unmet}
            >
                <FrameText name={name} preview={preview} record={record} />
            </ActivityDetailText>
        </ActivityLine>
    );
}

type FrameTextProps = {
    name: string | undefined;
    preview: string;
    record: ConnectionMessageEntry['detail'];
};

/**
 * The payload, after the name the server gave its event where the row says it; a frame that
 * carried nothing reads as its event.
 */
function FrameText({ name, preview, record }: FrameTextProps) {
    if (preview === '') {
        return record.event ?? name;
    }

    if (record.namedInRow !== true || record.event === undefined) {
        return preview;
    }

    return (
        <>
            <span className="me-gap-control text-text-secondary" data-part="activity-event-name">
                {record.event}
            </span>
            {preview}
        </>
    );
}
