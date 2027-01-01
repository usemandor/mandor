import { useMessages } from '@mandor/i18n';
import { fireAndForget } from '@mandor/shell';
import { IconButton } from '@mandor/ui';
import { use } from 'react';

import type { AckAnswer, ConnectionMessageEntry } from '../../activity-entry.js';
import { TimelineConnectionContext } from '../../connection-of-timeline.js';
import { useAnswerOffered } from '../../hooks/useAnswerOffered.js';
import { acknowledgeMessage } from '../../lib/acknowledge-message.js';

type AckActionsProps = { entry: ConnectionMessageEntry };

/** What a message that waits for the person's word offers on its line: take it or turn it down. */
export function AckActions({ entry }: AckActionsProps) {
    const connectionId = use(TimelineConnectionContext);
    const { ackDue, answered } = entry.detail;

    if (connectionId === undefined || ackDue === undefined || answered !== undefined) {
        return null;
    }

    return <OfferedAcks connectionId={connectionId} entry={entry} />;
}

/** Only a message that waits listens to its line and its subscription. */
function OfferedAcks({ connectionId, entry }: AckActionsProps & { connectionId: string }) {
    const offered = useAnswerOffered(connectionId, entry.detail.properties?.subscriptionIds?.[0]);

    if (!offered) {
        return null;
    }

    return (
        <span className="flex shrink-0 items-center gap-gap-tight" data-part="ack-actions">
            <AckButton answer="acknowledged" connectionId={connectionId} entry={entry} />
            <RejectButton connectionId={connectionId} entry={entry} />
        </span>
    );
}

const BUTTONS = {
    acknowledged: { icon: 'check', label: 'acknowledgeMessage' },
    rejected: { icon: 'circle-slash', label: 'rejectMessage' },
} as const;

type AckButtonProps = AckActionsProps & { answer: AckAnswer; connectionId: string };

/** STOMP 1.0 has no way to turn a message down. */
function RejectButton({ connectionId, entry }: Omit<AckButtonProps, 'answer'>) {
    if (entry.detail.ackDue?.refusable !== true) {
        return null;
    }

    return <AckButton answer="rejected" connectionId={connectionId} entry={entry} />;
}

/** The line under it opens its detail: neither the click nor its keys go through to it. */
function AckButton({ answer, connectionId, entry }: AckButtonProps) {
    const messages = useMessages('connections');
    const { icon, label } = BUTTONS[answer];

    return (
        <IconButton
            icon={icon}
            label={messages(label)}
            onClick={(event) => {
                event.stopPropagation();
                fireAndForget(acknowledgeMessage(connectionId, entry, answer));
            }}
            onKeyDown={(event) => {
                event.stopPropagation();
            }}
            size="xs"
        />
    );
}
