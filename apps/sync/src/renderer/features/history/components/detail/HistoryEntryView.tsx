import { useMessages } from '@mandor/i18n';
import type { HistoryEntry, HttpResponse } from '@mandor/schema';
import { Collapsible, CollapsibleBody, CollapsibleHeader, useRemembered } from '@mandor/ui';

import { ResponseHeaders } from '../../../../response/ResponseHeaders.js';
import { ResponsePanel } from '../../../../response/ResponsePanel.js';
import { failureDetail } from '../../../../response/lib/failure-detail.js';
import { failureCodeOf } from '../../lib/failure-code.js';

type HistoryEntryViewProps = {
    entry: HistoryEntry;
    resource: string;
};

type SendOutcomeProps = {
    outcome: HistoryEntry['outcome'];
    /** The resource the views of the answer file their state under, one per send. */
    resource: string;
};

const BAND = 'flex h-header min-w-0 shrink-0 items-center gap-gap-control px-pad-panel text-sm';

/**
 * How the send ended: the answer drawn by the views of a live one, or why it failed, with what
 * arrived of the answer under it.
 */
function SendOutcome({ outcome, resource }: SendOutcomeProps) {
    const errors = useMessages('errors');

    if (outcome.kind === 'failure') {
        return (
            <div className="flex min-h-0 min-w-0 flex-1 flex-col" data-part="history-entry-failure">
                <div className={BAND}>
                    <span className="min-w-0 truncate text-text-error">
                        {errors(failureCodeOf(outcome.code))}
                    </span>
                </div>
                <FailureMessage message={failureDetail(outcome.code, outcome.message)} />
                <Answer response={outcome.response} resource={resource} />
            </div>
        );
    }

    return <Answer response={outcome.response} resource={resource} />;
}

type AnswerProps = { resource: string; response: HttpResponse | undefined };

/** The answer in the views of a live one; a send that never got one has nothing here. */
function Answer({ resource, response }: AnswerProps) {
    if (response === undefined) {
        return null;
    }

    return (
        <div className="min-h-0 flex-1">
            <ResponsePanel resource={resource} response={response} />
        </div>
    );
}

/** What the transport said when the send failed, as it said it, selectable to be copied. */
function FailureMessage({ message }: { message: string }) {
    if (message === '') {
        return null;
    }

    return (
        <p className="min-w-0 px-pad-panel pb-pad-panel font-mono text-code break-all whitespace-pre-wrap text-text-primary select-text">
            {message}
        </p>
    );
}

/**
 * One send in full, read only: the request as it left, and under it what came back. The answer
 * is drawn by the views the request panel draws it with, so a stored send reads like a live one.
 * A send that failed says why in the words of its error, over what arrived of the answer.
 */
export function HistoryEntryView({ entry, resource }: HistoryEntryViewProps) {
    const labels = useMessages('history');
    const [sentOpen, setSentOpen] = useRemembered(`sent-open:${entry.id}`, false);
    const { outcome, request } = entry;

    return (
        <div className="flex h-full min-h-0 min-w-0 flex-col" data-part="history-entry">
            <div className={BAND} data-part="history-entry-request">
                <span className="shrink-0 font-semibold text-text-secondary">{request.method}</span>
                <span className="min-w-0 truncate text-text-primary">{request.url}</span>
            </div>
            <Collapsible onOpenChange={setSentOpen} open={sentOpen}>
                <CollapsibleHeader title={labels('sentRequest')} />
                <CollapsibleBody>
                    <ResponseHeaders headers={request.headers} />
                </CollapsibleBody>
            </Collapsible>
            <SendOutcome outcome={outcome} resource={`${resource}#${entry.id}`} />
        </div>
    );
}
