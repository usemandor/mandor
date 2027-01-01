import { useMessages } from '@mandor/i18n';
import { use, useMemo } from 'react';

import { EventsView } from './EventsView.js';
import type { BodyContent } from './lib/body-content.js';
import { HeardContext } from './lib/heard-context.js';
import { eventsOfBody } from './lib/heard-events.js';

type EventsPreviewProps = {
    content: BodyContent;
};

/** A body of events as a list: the ones heard as it arrived, or else the ones it reads back. */
export function EventsPreview({ content }: EventsPreviewProps) {
    const heard = use(HeardContext);

    if (heard !== undefined) {
        return <EventsView listed={heard} />;
    }

    return <ReadEvents content={content} />;
}

/** The text of a preview is empty until every byte is in, and only then the body is read. */
function ReadEvents({ content }: EventsPreviewProps) {
    const labels = useMessages('requests');
    const complete = content.text !== '';
    const listed = useMemo(
        () => (complete ? eventsOfBody(content.bytes) : undefined),
        [complete, content.bytes],
    );

    if (listed === undefined) {
        return (
            <span className="block p-pad-panel text-xs text-text-secondary">
                {labels('bodyLoading')}
            </span>
        );
    }

    return <EventsView listed={{ ...listed, arriving: false }} />;
}
