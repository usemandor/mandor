import type { PropsWithChildren } from 'react';

import { cn } from '../../lib/cn.js';

/** Whose a line is: unchanged, added, removed, or one of the two sides of a clash. */
export type DiffTone = 'plain' | 'added' | 'removed' | 'mine' | 'theirs';

type DiffLineProps = PropsWithChildren<{
    tone?: DiffTone | undefined;
}>;

const FILLS: Record<DiffTone, string> = {
    plain: '',
    added: 'bg-surface-success-tint',
    removed: 'bg-surface-error-tint',
    mine: 'bg-surface-info-tint/55',
    theirs: 'bg-surface-iris-tint/55',
};

/** One line of a file being compared: its numbers in the gutter and its text, tinted by tone. */
export function DiffLine({ children, tone = 'plain' }: DiffLineProps) {
    return (
        <div
            className={cn(
                'flex min-w-0 items-start',
                'min-h-5.5 pe-pad-control',
                'font-mono text-xs leading-5.5 text-text-primary',
                FILLS[tone],
            )}
            data-part="diff-line"
            data-tone={tone}
        >
            {children}
        </div>
    );
}
