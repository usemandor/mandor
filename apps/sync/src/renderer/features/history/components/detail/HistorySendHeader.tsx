import { useLanguage, useMessages } from '@mandor/i18n';
import { envStore } from '@mandor/env';
import { stoppedByPerson, type HistoryEntry } from '@mandor/schema';
import { Card, MethodMark, Tooltip } from '@mandor/ui';
import { useStore } from 'zustand';

import { ResponseSummary } from '../../../../response/ResponseSummary.js';
import { sendMomentOf } from '../../lib/send-moment.js';
import { sendAddressOf, sendMarkOf } from '../../lib/send-said.js';
import { HistoryOpenButton } from './HistoryOpenButton.js';

type HistorySendHeaderProps = {
    entry: HistoryEntry;
};

/** What the send was and how it ended, at a glance: its address whole, and the facts of it. */
export function HistorySendHeader({ entry }: HistorySendHeaderProps) {
    const labels = useMessages('history');
    const address = sendAddressOf(entry.request.url, entry.request);

    return (
        <Card aria-label={labels('sentCard')} size="content">
            <div
                className="flex min-w-0 items-center gap-gap-control px-pad-panel py-pad-control"
                data-part="history-send-header"
            >
                <div className="flex min-w-0 flex-1 flex-col gap-gap-tight">
                    <div className="flex min-w-0 items-center gap-gap-control text-sm">
                        <MethodMark method={sendMarkOf(entry.request)} />
                        <Tooltip content={address} whenCut>
                            <span className="min-w-0 truncate text-text-primary">{address}</span>
                        </Tooltip>
                    </div>
                    <HistorySendFacts entry={entry} />
                </div>
                <HistoryOpenButton entry={entry} />
            </div>
        </Card>
    );
}

type HistorySendFactsProps = {
    entry: HistoryEntry;
};

/**
 * The line under the address: how it ended, what it took and weighed, when it left and in which
 * environment, named while the workspace still has it.
 */
function HistorySendFacts({ entry }: HistorySendFactsProps) {
    const labels = useMessages('history');
    const language = useLanguage();
    const { day, key, time } = sendMomentOf(entry.sentAt, new Date(), language);

    return (
        <div
            className="flex min-w-0 flex-wrap items-center gap-x-gap-control text-sm text-text-secondary"
            data-part="history-send-facts"
        >
            <HistoryFailedMark outcome={entry.outcome} />
            <HistorySummaryFacts outcome={entry.outcome} />
            <span>{labels(key, { day, time })}</span>
            <HistoryEnvironment id={entry.environmentId} workspaceId={entry.workspaceId} />
        </div>
    );
}

type OutcomeProps = { outcome: HistoryEntry['outcome'] };

function HistoryFailedMark({ outcome }: OutcomeProps) {
    const labels = useMessages('history');

    if (outcome.kind !== 'failure' || stoppedByPerson(outcome)) {
        return null;
    }

    return <span className="font-semibold text-text-error">{labels('failed')}</span>;
}

/** The status, time and weight of what came, as the panel of a live response says them. */
function HistorySummaryFacts({ outcome }: OutcomeProps) {
    if (outcome.response === undefined) {
        return null;
    }

    return (
        <div className="flex min-w-0 items-center">
            <ResponseSummary response={outcome.response} />
        </div>
    );
}

type HistoryEnvironmentProps = { id: string | null; workspaceId: string };

function HistoryEnvironment({ id, workspaceId }: HistoryEnvironmentProps) {
    const labels = useMessages('history');
    const name = useStore(envStore, (state) =>
        state.readWorkspaceId === workspaceId
            ? state.environments.find((environment) => environment.id === id)?.name
            : undefined,
    );

    if (name === undefined) {
        return null;
    }

    return <span className="truncate">{labels('environment', { name })}</span>;
}
