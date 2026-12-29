import type { HistorySummary } from '@mandor/schema';

/** How the send ended, in one word of the row: the status of an answer, else `failed`. */
export function outcomeText({ outcome }: HistorySummary, failed: string): string {
    if (outcome.kind === 'failure') {
        return failed;
    }

    return String(outcome.status);
}
