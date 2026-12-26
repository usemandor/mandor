import { WarningIcon } from '@mandor/icons';
import { cn } from '@mandor/ui';
import type { PropsWithChildren } from 'react';

import { ActivityHint } from './ActivityHint.js';

/** A payload reads in the ink of the content; what the app says about the line reads aside. */
const INKS = { message: 'text-text-primary', note: 'text-text-secondary' } as const;

type ActivityDetailTextProps = PropsWithChildren<{
    ink: keyof typeof INKS;
    part?: string | undefined;
    /** Why the frame did not meet its schema, when it did not. */
    unmet?: string | undefined;
}>;

/** The detail of a line, on one line, and the warning that stays at the end of its text. */
export function ActivityDetailText({ children, ink, part, unmet }: ActivityDetailTextProps) {
    return (
        <span
            className="flex min-w-0 flex-1 items-center gap-gap-icon-text"
            data-part="activity-detail-text"
        >
            <span className={cn('min-w-0 truncate', INKS[ink])} data-part={part}>
                {children}
            </span>
            <UnmetMark reason={unmet} />
        </span>
    );
}

function UnmetMark({ reason }: { reason: string | undefined }) {
    if (reason === undefined) {
        return null;
    }

    return (
        <ActivityHint className="flex shrink-0 items-center" content={reason}>
            <span
                aria-label={reason}
                className="flex items-center text-text-warning"
                data-part="activity-schema-unmet"
                role="img"
            >
                <WarningIcon size="xs" />
            </span>
        </ActivityHint>
    );
}
