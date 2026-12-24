import { formatBytes, formatNumber, useLanguage } from '@mandor/i18n';
import { tallyOf } from '../../activity-tally.js';
import type { ActivityEntry } from '../../activity-entry.js';

type ActivityTallyProps = {
    entries: readonly ActivityEntry[];
};

/**
 * What the connection moved, beside the title of the timeline: how many entries, and how many
 * arrived and left with their bytes. It counts what the timeline holds, not what the filter
 * leaves on screen, in the tertiary ink of a count read in passing.
 */
export function ActivityTally({ entries }: ActivityTallyProps) {
    const language = useLanguage();
    const tally = tallyOf(entries);
    const inbound = `↓${formatNumber(tally.inbound.count, language)}·${formatBytes(tally.inbound.bytes, language)}`;
    const outbound = `↑${formatNumber(tally.outbound.count, language)}·${formatBytes(tally.outbound.bytes, language)}`;

    return (
        <span
            className="flex min-w-0 items-center gap-gap-control text-xs text-text-tertiary tabular-nums"
            data-part="activity-tally"
        >
            <span>{entries.length}</span>
            {/* Inline, so the line it does not fit in ends in an ellipsis: a flex row only cuts it. */}
            <span className="min-w-0 truncate">
                <span>{inbound}</span> <span aria-hidden="true">·</span> <span>{outbound}</span>
            </span>
        </span>
    );
}
