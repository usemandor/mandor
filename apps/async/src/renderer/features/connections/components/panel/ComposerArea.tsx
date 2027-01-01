import { useMessages } from '@mandor/i18n';
import type { Connection, ResourceUri } from '@mandor/schema';
import { usePaneDirection } from '@mandor/shell';
import { Card, SplitHalf, SplitPane } from '@mandor/ui';
import type { ComponentProps, PropsWithChildren } from 'react';

import { composedKindOf } from '../../../../composer/composed-kind.js';
import type { ConnectionStrip } from '../strip/ConnectionStrip.js';
import { ConnectionActivity } from './ConnectionActivity.js';
import { EventHalf } from './EventHalf.js';

type ComposerAreaProps = PropsWithChildren<
    Omit<ComponentProps<typeof ConnectionStrip>, 'payloadType'> & {
        connection: Connection;
        crumbs: readonly string[];
        eventName: string;
        /** Half each until the line is dragged, as in Request: neither side is born the small one. */
        initialSplit: number;
        onClose: () => void;
        onEventChange: (event: string) => void;
        onSplitChange: (split: number) => void;
        resource: ResourceUri;
        split: number;
        timeline: ComponentProps<typeof ConnectionActivity>['timeline'];
    }
>;

/**
 * What sits under the card of the connection: the event beside the activity, or over it under the
 * horizontal layout or when the group is too narrow for both, each on a card of its own with the
 * gutter of the frame between them. The activity belongs to the connection, so it stays whether an
 * event is open or not; only the half of the event changes. A connection that only listens has no
 * such half: its activity takes the whole width.
 */
export function ComposerArea(props: ComposerAreaProps) {
    const { children, connection, resource, timeline, connectionId } = props;

    if (composedKindOf(connection.transport) === undefined) {
        return (
            <div className="flex min-h-0 min-w-0 flex-1 flex-col" data-part="activity-alone">
                <ConnectionActivity
                    connectionId={connectionId}
                    resource={resource}
                    timeline={timeline}
                >
                    {children}
                </ConnectionActivity>
            </div>
        );
    }

    return <SplitComposer {...props} />;
}

function SplitComposer({
    children,
    connection,
    crumbs,
    eventName,
    initialSplit,
    onClose,
    onEventChange,
    onSplitChange,
    resource,
    split,
    timeline,
    ...strip
}: ComposerAreaProps) {
    const messages = useMessages('connections');
    const direction = usePaneDirection();

    return (
        <SplitPane
            className="min-h-0 flex-1"
            direction={direction}
            gap="gutter"
            initial={initialSplit}
            label={messages('resizeSplit')}
            onValueChange={onSplitChange}
            value={split}
        >
            <SplitHalf>
                <Card aria-label={messages('message')}>
                    <EventHalf
                        connection={connection}
                        crumbs={crumbs}
                        eventName={eventName}
                        onClose={onClose}
                        onEventChange={onEventChange}
                        {...strip}
                    />
                </Card>
            </SplitHalf>
            <SplitHalf>
                <ConnectionActivity
                    connectionId={strip.connectionId}
                    resource={resource}
                    timeline={timeline}
                >
                    {children}
                </ConnectionActivity>
            </SplitHalf>
        </SplitPane>
    );
}
