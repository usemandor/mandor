import { formatBytes, formatNumber, useLanguage, useMessages } from '@mandor/i18n';
import { ArrowInboundIcon, ArrowOutboundIcon } from '@mandor/icons';
import { cn, Tooltip } from '@mandor/ui';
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
 *
 * What it draws follows the room of the head and never the length of a number, so nothing comes
 * and goes while entries arrive: the bytes in a wide one, both counts in one of half a window, the
 * total in the narrowest. Hover says the whole of a side in any of them.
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
    const direction = messages(label);
    const count = formatNumber(tally.count, language);
    const bytes = messages('byteCount', { count: tally.bytes });

    return (
        <Tooltip content={messages('tallySide', { bytes, count, direction })}>
            <span
                className="flex shrink-0 items-center gap-gap-tight whitespace-nowrap @max-md:hidden"
                data-part="activity-tally-side"
            >
                <span
                    aria-label={direction}
                    className={cn('flex shrink-0 items-center', ink)}
                    role="img"
                >
                    {children}
                </span>
                {count}
                <span className="@max-xl:hidden">{` · ${formatBytes(tally.bytes, language)}`}</span>
            </span>
        </Tooltip>
    );
}
