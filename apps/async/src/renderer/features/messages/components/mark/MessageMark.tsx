import { useItem } from '@mandor/collections';
import type { ConnectionTransport } from '@mandor/schema';
import { IncomingMessageMark } from '@mandor/shell';
import type { PropsWithChildren } from 'react';

/** Its children are the mark of the transport, which a message that goes out keeps. */
type MessageMarkProps = PropsWithChildren<{
    transport: ConnectionTransport;
}>;

/** The mark of a saved message: one the server sends wears the mark of what comes in instead. */
export function MessageMark({ children, transport }: MessageMarkProps) {
    const { direction } = useItem();

    if (direction === 'incoming') {
        return <IncomingMessageMark transport={transport} />;
    }

    return children;
}
