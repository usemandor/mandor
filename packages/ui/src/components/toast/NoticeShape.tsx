import type { PropsWithChildren } from 'react';

import { cn } from '../../lib/cn.js';
import { TOAST_ICONS, type ToastTone } from '../../lib/toast-queue.js';

/** The glyph alone carries the tone: no box behind it, and the surface the same for every one. */
const TONE_COLORS: Record<ToastTone, string> = {
    error: 'text-text-error',
    info: 'text-text-info',
    removed: 'text-text-secondary',
    success: 'text-text-success',
    warning: 'text-text-warning',
};

type NoticeShapeProps = PropsWithChildren<{
    tone: ToastTone;
}>;

/**
 * The one shape of a notice, floating or listed: the glyph of its tone on the line of the title,
 * the text, then the action and the way out, centred on the whole of it however many lines it has.
 */
export function NoticeShape({ children, tone }: NoticeShapeProps) {
    const Glyph = TOAST_ICONS[tone];

    return (
        <div className="flex w-full items-start gap-gap-control" data-part="notice-shape">
            <span
                className={cn('grid h-control-sm shrink-0 place-items-center', TONE_COLORS[tone])}
                data-part="notice-icon"
            >
                <Glyph />
            </span>
            {children}
        </div>
    );
}
