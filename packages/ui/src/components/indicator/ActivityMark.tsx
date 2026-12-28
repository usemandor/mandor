import type { PropsWithChildren } from 'react';

import { cn } from '../../lib/cn.js';

/** What a mark says by its colour: which way it went, or how it turned out. Never decoration. */
export type ActivityTone = 'inbound' | 'outbound' | 'opened' | 'failed' | 'quiet';

const TONE_CLASSES: Record<ActivityTone, string> = {
    failed: 'bg-surface-error-tint text-text-error',
    inbound: 'bg-surface-iris-tint text-text-iris',
    opened: 'bg-surface-success-tint text-text-success',
    outbound: 'bg-surface-info-tint text-text-info',
    quiet: 'bg-surface-control text-text-secondary',
};

type ActivityMarkProps = PropsWithChildren<{
    label: string;
    tone: ActivityTone;
}>;

/**
 * The tinted square that opens every line of the activity and heads its detail. It is shorter
 * than the line, and its glyph keeps air on every side: a mark is read beside the words, not over
 * them.
 */
export function ActivityMark({ children, label, tone }: ActivityMarkProps) {
    return (
        <span
            aria-label={label}
            className={cn(
                'flex size-4 shrink-0 items-center justify-center rounded-sm',
                TONE_CLASSES[tone],
            )}
            data-part="activity-mark"
            data-tone={tone}
            role="img"
        >
            {children}
        </span>
    );
}
