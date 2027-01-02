import { useMessages } from '@mandor/i18n';
import { stoppedByPerson, type HistoryEntry } from '@mandor/schema';
import { cn } from '@mandor/ui';

import { AnswerCard } from '../../../../response/AnswerCard.js';
import { failureDetail } from '../../../../response/lib/failure-detail.js';
import { failureCodeOf } from '../../lib/failure-code.js';
import { HistoryAnswer } from './HistoryAnswer.js';

type HistoryResponseCardProps = {
    outcome: HistoryEntry['outcome'];
    resource: string;
};

/** What came back, or why nothing did, with what arrived of the answer under it. */
export function HistoryResponseCard({ outcome, resource }: HistoryResponseCardProps) {
    const labels = useMessages('history');

    return (
        <AnswerCard answer={resource} label={labels('responseCard')}>
            <HistoryFailure outcome={outcome} />
            <HistoryAnswer resource={resource} response={outcome.response} />
        </AnswerCard>
    );
}

type HistoryFailureProps = {
    outcome: HistoryEntry['outcome'];
};

/** Why a send failed, in the words of its error and then as the transport said it. */
function HistoryFailure({ outcome }: HistoryFailureProps) {
    const errors = useMessages('errors');

    if (outcome.kind !== 'failure') {
        return null;
    }

    const stopped = stoppedByPerson(outcome);

    return (
        <div className="flex min-w-0 shrink-0 flex-col" data-part="history-entry-failure">
            <p
                className={cn(
                    'min-w-0 px-pad-panel py-pad-control text-sm',
                    stopped ? 'text-text-secondary' : 'text-text-error',
                )}
            >
                {errors(failureCodeOf(outcome.code))}
            </p>
            <HistoryFailureDetail
                message={stopped ? '' : failureDetail(outcome.code, outcome.message)}
            />
        </div>
    );
}

/** What the transport said, selectable to be copied. */
function HistoryFailureDetail({ message }: { message: string }) {
    if (message === '') {
        return null;
    }

    return (
        <p className="min-w-0 px-pad-panel pb-pad-panel font-mono text-code break-all whitespace-pre-wrap text-text-primary select-text">
            {message}
        </p>
    );
}
