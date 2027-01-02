import { useLanguage, useMessages } from '@mandor/i18n';
import type { HistorySummary } from '@mandor/schema';
import { Checkbox, cn, ListRow, MethodMark, RowLabel } from '@mandor/ui';
import { memo } from 'react';
import { useStore } from 'zustand';

import { statusFamilyOf } from '../../../../response/lib/format-response.js';
import { STATUS_TONE } from '../../../../response/lib/status-tone.js';
import { historyStore } from '../../history-store.js';
import { selectHistoryFor } from '../../select-history-for.js';
import { formatSentTime } from '../../lib/format-sent-time.js';
import { outcomeText } from '../../lib/outcome-text.js';
import { rowTipOf } from '../../lib/row-tip.js';
import { sendMarkOf, sendNameOf } from '../../lib/send-said.js';
import { urlPartsOf } from '../../lib/url-parts.js';

type HistoryRowProps = {
    summary: HistorySummary;
    workspaceId: string;
};

const FACT = 'shrink-0 tabular-nums text-xs';

/**
 * One send of the list in one line: what it asked, how it ended and when. The host, the time it
 * took and the weight of the answer are said by the tooltip of its path. Taking the row opens
 * the send; the box is the other thing, picking it to compare or delete. It is no tab stop of
 * its own — the row is — so from the keyboard Enter opens the send and space picks it.
 */
export const HistoryRow = memo(function HistoryRow({ summary, workspaceId }: HistoryRowProps) {
    const language = useLanguage();
    const open = useStore(
        historyStore,
        (state) => selectHistoryFor(workspaceId)(state).openId === summary.id,
    );
    const { host, path } = urlPartsOf(summary.url);

    return (
        <ListRow
            className="px-pad-panel"
            onSelect={(activation) => {
                if (activation.space === true) {
                    historyStore.getState().toggleSelected(workspaceId, summary.id);

                    return;
                }

                historyStore.getState().setOpen(workspaceId, summary.id);
            }}
            selected={open}
        >
            <HistoryMark summary={summary} workspaceId={workspaceId} />
            <RowLabel tip={rowTipOf(host === '' ? path : host, summary, language)}>
                {sendNameOf(path, summary)}
            </RowLabel>
            <HistoryOperation graphql={summary.graphql} />
            <HistoryOutcome summary={summary} />
            <span className={cn(FACT, 'text-text-secondary')}>
                {formatSentTime(summary.sentAt, language)}
            </span>
        </ListRow>
    );
});

/**
 * The verb of the send, which the box of picking takes the place of while the row is pointed or
 * walked to. With something picked, every row shows both: the verb never goes then.
 */
function HistoryMark({ summary, workspaceId }: HistoryRowProps) {
    const labels = useMessages('history');
    const picked = useStore(historyStore, (state) =>
        selectHistoryFor(workspaceId)(state).selected.includes(summary.id),
    );
    const picking = useStore(
        historyStore,
        (state) => selectHistoryFor(workspaceId)(state).selected.length > 0,
    );

    return (
        <span
            className={cn(
                'flex shrink-0 items-center gap-gap-icon-text',
                picking ? 'w-17' : 'w-11',
            )}
            data-part="history-mark"
        >
            <span
                className={cn(
                    'flex items-center',
                    !picking && 'hidden group-hover:flex group-focus-visible:flex',
                )}
            >
                <Checkbox
                    checked={picked}
                    label={labels('pickToCompare', { method: summary.method, url: summary.url })}
                    onCheckedChange={() => {
                        historyStore.getState().toggleSelected(workspaceId, summary.id);
                    }}
                    onClick={(event) => {
                        event.stopPropagation();
                    }}
                />
            </span>
            <span className={cn(!picking && 'group-hover:hidden group-focus-visible:hidden')}>
                <MethodMark compact method={sendMarkOf(summary)} />
            </span>
        </span>
    );
}

/** The operation a send of GraphQL ran, beside the path; an anonymous one has nothing to say. */
function HistoryOperation({ graphql }: { graphql: HistorySummary['graphql'] }) {
    if (graphql?.operationName === undefined) {
        return null;
    }

    return (
        <span
            className={cn(FACT, 'max-w-28 truncate text-text-secondary')}
            data-part="history-operation"
        >
            {graphql.operationName}
        </span>
    );
}

function HistoryOutcome({ summary }: { summary: HistorySummary }) {
    const labels = useMessages('history');
    const { outcome } = summary;
    const fault = outcome.kind === 'failure' || outcome.graphqlErrors > 0;
    const tone =
        outcome.kind === 'response' && !fault
            ? STATUS_TONE[statusFamilyOf(outcome.status)]
            : 'text-text-error';

    return (
        <span
            className={cn(FACT, 'font-semibold', tone)}
            data-fault={fault}
            data-part="history-outcome"
        >
            {outcomeText(summary, labels('failed'))}
        </span>
    );
}
