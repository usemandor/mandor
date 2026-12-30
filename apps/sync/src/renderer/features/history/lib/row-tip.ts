import { formatBytes, formatDuration } from '@mandor/i18n';
import type { HistorySummary } from '@mandor/schema';

/** What the row of a send leaves out: where it went and, when answered, how long and how much. */
export function rowTipOf(host: string, { outcome }: HistorySummary, language: string): string {
    if (outcome.kind !== 'response') {
        return host;
    }

    const took = formatDuration(outcome.totalMs, language);

    return `${host}\n${took} · ${formatBytes(outcome.bodyBytes, language)}`;
}
