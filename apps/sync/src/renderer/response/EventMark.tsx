import { useMessages } from '@mandor/i18n';
import { ArrowInboundIcon, ErrorIcon } from '@mandor/icons';
import { ActivityMark } from '@mandor/ui';

type EventMarkProps = {
    /** Whether the line is the end of a refused call and not something the server sent. */
    ended: boolean;
};

/** The mark of one line of the events, the one the activity of a connection gives the same thing. */
export function EventMark({ ended }: EventMarkProps) {
    const labels = useMessages('requests');

    if (ended) {
        return (
            <ActivityMark label={labels('callEnded')} tone="failed">
                <ErrorIcon size="2xs" />
            </ActivityMark>
        );
    }

    return (
        <ActivityMark label={labels('eventReceived')} tone="inbound">
            <ArrowInboundIcon size="2xs" />
        </ActivityMark>
    );
}
