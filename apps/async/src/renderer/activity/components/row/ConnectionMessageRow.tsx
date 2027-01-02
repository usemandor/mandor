import { localEndOf } from '@mandor/ipc';
import { cn } from '@mandor/ui';
import { memo } from 'react';

import type { ConnectionMessageEntry } from '../../activity-entry.js';
import { useEntryWords } from '../../hooks/useEntryWords.js';
import { useTopicInk } from '../../hooks/useTopicInk.js';
import { useUnmetReason } from '../../hooks/useUnmetReason.js';
import { isCallNote } from '../../lib/call-words.js';
import { messagePreview } from '../../lib/message-preview.js';
import { AckActions } from './AckActions.js';
import { ActivityDetailText } from './ActivityDetailText.js';
import { ActivityLine } from './ActivityLine.js';
import { BrokerFacts } from './BrokerFacts.js';
import { BrokerNoteRow } from './BrokerNoteRow.js';
import { CutShortRow } from './CutShortRow.js';
import { EntryMark } from './EntryMark.js';
import { LostOperationRow } from './LostOperationRow.js';
import { RetainedMenu } from './RetainedMenu.js';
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

    const { broker, subscription } = entry.detail;

    if (broker !== undefined || subscription !== undefined || isCallNote(entry.detail)) {
        return <BrokerNoteRow entry={entry} />;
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
        <RetainedMenu record={record}>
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
                <AckActions entry={entry} />
                <BrokerFacts record={record} />
            </ActivityLine>
        </RetainedMenu>
    );
}

type FrameTextProps = {
    name: string | undefined;
    preview: string;
    record: ConnectionMessageEntry['detail'];
};

/** A long topic gives way before it hides the payload; the log is the width it is measured in. */
const EVENT_NAME =
    'me-gap-control inline-block max-w-28 truncate align-bottom @lg:max-w-72 @3xl:max-w-none';

/**
 * The payload, after the name the server gave its event where the row says it; a frame that
 * carried nothing reads as its event.
 */
function FrameText({ name, preview, record }: FrameTextProps) {
    const ink = useTopicInk(record);

    if (preview === '') {
        return record.event ?? name;
    }

    if (record.namedInRow !== true || record.event === undefined) {
        return preview;
    }

    return (
        <>
            <span
                className={cn(EVENT_NAME, ink ?? 'text-text-secondary')}
                data-part="activity-event-name"
            >
                {record.event}
            </span>
            {preview}
        </>
    );
}
