import type { HistorySummary } from '@mandor/schema';

import { statusRefused } from '../../../response/lib/format-response.js';
import { EVERY_SEND, FAILED_SENDS, type WorkspaceHistory } from '../history.slice.js';
import { outcomeText } from './outcome-text.js';
import { sendMarkOf, sendNameOf } from './send-said.js';

/** What a send is searched by besides what its row holds: the word of a failure and the names. */
export type FilterWords = { failed: string; names: ReadonlyMap<string, string> };

type Keeps = (summary: HistorySummary) => boolean;

/** Whether a send went wrong: no answer, a status that refuses, or errors of GraphQL. */
function sendFailed({ outcome }: HistorySummary): boolean {
    return outcome.kind === 'failure' || statusRefused(outcome.status) || outcome.graphqlErrors > 0;
}

/** The choices of the list that are no request of their own. */
const CHOICES: ReadonlyMap<string, Keeps> = new Map([
    [EVERY_SEND, () => true],
    [FAILED_SENDS, sendFailed],
]);

/** Everything a person could type to find the send, in one line. */
function textOf(summary: HistorySummary, { failed, names }: FilterWords): string {
    const { graphql, itemPath, method, url } = summary;
    const added = [sendMarkOf(summary), sendNameOf(graphql?.operationName ?? '', summary)];
    const name = itemPath === null ? '' : (names.get(itemPath) ?? '');

    return [method, url, outcomeText(summary, failed), name, ...added].join(' ').toLowerCase();
}

/** Which sends a narrowing keeps: the ones of the choice that hold every word typed. */
export function sendsMatching(
    { query, show }: Pick<WorkspaceHistory, 'query' | 'show'>,
    words: FilterWords,
): Keeps {
    const wanted = query
        .toLowerCase()
        .split(/\s+/u)
        .filter((word) => word !== '');
    const chosen: Keeps = CHOICES.get(show) ?? ((summary) => summary.itemPath === show);

    if (wanted.length === 0) {
        return chosen;
    }

    return (summary) => {
        const text = textOf(summary, words);

        return chosen(summary) && wanted.every((word) => text.includes(word));
    };
}
