import type { PropsWithChildren } from 'react';

import { cn } from '../../lib/cn.js';
import { TOAST_ICONS, type ToastTone } from '../../lib/toast-queue.js';

/** The glyph alone carries the tone: no box behind it, and the surface the same for every one. */
const TONE_COLORS: Record<ToastTone, string> = {
    error: 'text-text-error',
    info: 'text-text-info',
    success: 'text-text-success',
    warning: 'text-text-warning',
};

type NoticeProps = PropsWithChildren<{
    tone: ToastTone;
}>;

/**
 * The one shape of a notice, floating or listed: the glyph of its tone, the text, then the action
 * and the way out on the line of the title.
 */
export function Notice({ children, tone }: NoticeProps) {
    const Glyph = TOAST_ICONS[tone];

    return (
        <div className="flex w-full items-start gap-gap-control" data-part="notice-form">
            <span
                className={cn(
                    'flex h-control-sm shrink-0 items-center justify-center',
                    TONE_COLORS[tone],
                )}
                data-part="notice-icon"
            >
                <Glyph />
            </span>
            {children}
        </div>
    );
}
