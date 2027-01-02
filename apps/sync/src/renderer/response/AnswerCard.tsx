import { useMessages } from '@mandor/i18n';
import { useSplit } from '@mandor/shell';
import { Card, SplitHalf, SplitPane } from '@mandor/ui';
import type { PropsWithChildren } from 'react';

import { EventDetail } from './EventDetail.js';
import { useEventChoice } from './hooks/useEventChoice.js';
import { EventChoiceContext } from './lib/event-choice.js';

/** The list keeps the larger part, as the activity of a connection does over its detail. */
const LIST_SHARE = 60;

/** The narrowest answer with its event beside it: any less and the event wraps at every word. */
const ROOM = 960;

type AnswerCardProps = PropsWithChildren<{
    /** Which answer is drawn: an event opened of one is not open in the next. */
    answer: string | undefined;
    label: string;
}>;

/**
 * The card of an answer and, while an event of its list is open, a card of its own for the
 * event: under the answer, or beside it where both fit. Any other answer is its card alone.
 */
export function AnswerCard({ answer, children, label }: AnswerCardProps) {
    const labels = useMessages('requests');
    const [split, setSplit] = useSplit('response-event', LIST_SHARE);
    const { choice, close, opened } = useEventChoice(answer);

    return (
        <SplitPane
            className="h-full"
            collapsed={opened === undefined}
            direction="fit"
            gap="gutter"
            initial={LIST_SHARE}
            label={labels('eventResize')}
            onValueChange={setSplit}
            room={ROOM}
            value={split}
        >
            <SplitHalf>
                <Card aria-label={label}>
                    <EventChoiceContext value={choice}>{children}</EventChoiceContext>
                </Card>
            </SplitHalf>
            <EventHalf onClose={close} opened={opened} />
        </SplitPane>
    );
}

type EventHalfProps = {
    onClose: () => void;
    opened: ReturnType<typeof useEventChoice>['opened'];
};

function EventHalf({ onClose, opened }: EventHalfProps) {
    const labels = useMessages('requests');

    if (opened === undefined) {
        return null;
    }

    return (
        <SplitHalf>
            <Card aria-label={labels('eventDetail')}>
                <EventDetail event={opened.event} onClose={onClose} source={opened.source} />
            </Card>
        </SplitHalf>
    );
}
