import { formatBytes, formatNumber, useLanguage, useMessages } from '@mandor/i18n';
import { ArrowInboundIcon, ArrowOutboundIcon } from '@mandor/icons';
import { cn } from '@mandor/ui';
import type { PropsWithChildren } from 'react';

import type { ActivityEntry } from '../../activity-entry.js';
import { tallyOf } from '../../activity-tally.js';

/** Each side wears the colour of its mark on the lines below. */
const SIDES = {
    inbound: { ink: 'text-text-iris', label: 'directionIn' },
    outbound: { ink: 'text-text-info', label: 'directionOut' },
} as const;

type ActivityTallyProps = {
    entries: readonly ActivityEntry[];
};

/**
 * What the connection moved, beside the title of the timeline: how many entries, and how many
 * arrived and left with their bytes. It counts what the timeline holds, not what the filter
 * leaves on screen, in the secondary ink of a count read in passing.
 */
export function ActivityTally({ entries }: ActivityTallyProps) {
    const tally = tallyOf(entries);

    return (
        <span
            className="flex min-w-0 items-center gap-gap-control text-xs text-text-secondary tabular-nums"
            data-part="activity-tally"
        >
            <span>{entries.length}</span>
            <TallySide side="inbound" tally={tally.inbound}>
                <ArrowInboundIcon size="xs" />
            </TallySide>
            <TallySide side="outbound" tally={tally.outbound}>
                <ArrowOutboundIcon size="xs" />
            </TallySide>
        </span>
    );
}

type TallySideProps = PropsWithChildren<{
    side: keyof typeof SIDES;
    tally: ReturnType<typeof tallyOf>[keyof typeof SIDES];
}>;

function TallySide({ children, side, tally }: TallySideProps) {
    const messages = useMessages('connections');
    const language = useLanguage();
    const { ink, label } = SIDES[side];

    return (
        // band-policy: one-line — a weight that does not fit wraps out of sight: whole or absent.
        <span
            className="flex h-row min-w-min flex-wrap items-center gap-x-gap-tight overflow-hidden @max-md:hidden"
            data-part="activity-tally-side"
        >
            {/* band-policy: one-line — as high as the row, so the next line stays out of sight. */}
            <span className="flex h-row items-center gap-gap-tight">
                <span
                    aria-label={messages(label)}
                    className={cn('flex shrink-0 items-center', ink)}
                    role="img"
                >
                    {children}
                </span>
                {formatNumber(tally.count, language)}
            </span>
            <span>{` · ${formatBytes(tally.bytes, language)}`}</span>
        </span>
    );
}
