import { useMessages } from '@mandor/i18n';
import { fireAndForget, isApplePlatform, shortcutLabel } from '@mandor/shell';
import { EmptyAction, EmptyActions, EmptyArea, useRemembered } from '@mandor/ui';

import { usePossibleResponses } from '../../hooks/usePossibleResponses.js';
import { sendItem } from '../../lib/send-item.js';
import { PossibleResponses } from './PossibleResponses.js';
import { UnansweredHalf } from './UnansweredHalf.js';

type SendIdleProps = { resource: string };

/**
 * The half before a send: what can be done from it, one quiet line each. Sending, and reading
 * what the request documents that it may get, when it documents something.
 */
export function SendIdle({ resource }: SendIdleProps) {
    const labels = useMessages('requests');
    const responses = usePossibleResponses(resource);
    const [reading, setReading] = useRemembered('possible-responses', false);

    if (reading && responses.length > 0) {
        return (
            <PossibleResponses
                onClose={() => {
                    setReading(false);
                }}
                resource={resource}
                responses={responses}
            />
        );
    }

    return (
        <UnansweredHalf>
            <div className="h-full min-h-0 min-w-0" data-part="response-summary" data-state="idle">
                <EmptyArea>
                    <EmptyActions>
                        <EmptyAction
                            icon="send"
                            onClick={() => {
                                fireAndForget(sendItem(resource));
                            }}
                            shortcut={shortcutLabel('$mod+Enter', isApplePlatform())}
                        >
                            {labels('responseIdle')}
                        </EmptyAction>
                        <PossibleResponsesAction
                            count={responses.length}
                            onOpen={() => {
                                setReading(true);
                            }}
                        />
                    </EmptyActions>
                </EmptyArea>
            </div>
        </UnansweredHalf>
    );
}

type PossibleResponsesActionProps = { count: number; onOpen: () => void };

function PossibleResponsesAction({ count, onOpen }: PossibleResponsesActionProps) {
    const labels = useMessages('requests');

    if (count === 0) {
        return null;
    }

    return (
        <EmptyAction icon="view-list" onClick={onOpen}>
            {labels('possibleResponses')}
        </EmptyAction>
    );
}
