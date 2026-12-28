import {
    CheckIcon,
    DeleteIcon,
    ErrorIcon,
    InfoIcon,
    WarningIcon,
    type IconComponent,
} from '@mandor/icons';

export type ToastTone = 'error' | 'info' | 'removed' | 'success' | 'warning';

export type ToastAction = {
    label: string;
    onSelect: () => void;
};

/** What a caller asks for. The queue owns the identity. */
export type ToastRequest = {
    action?: ToastAction | undefined;
    detail?: string | undefined;
    /** What makes two notices the same one. Without it, the tone and the title do. */
    key?: string | undefined;
    /** It says where something stands, whole: a newer one takes its place and is not counted. */
    replaces?: boolean | undefined;
    title: string;
    tone: ToastTone;
};

/** A notice that was closed stays listed, shut, while it fades; the next one clears it. */
export type ToastSpec = ToastRequest & { count: number; id: string; key: string; open: boolean };

/** Four is a wall of text in the corner. The one that leaves is the oldest. */
const VISIBLE_LIMIT = 3;

const TONE_DURATIONS: Record<ToastTone, number> = {
    success: 4000,
    info: 4000,
    // Its notice carries the way back: it stays long enough to read it and reach for it.
    removed: 8000,
    warning: 6000,
    // A failure the user has not read yet is not a failure they have been told about.
    error: Number.POSITIVE_INFINITY,
};

export const TOAST_ICONS: Record<ToastTone, IconComponent> = {
    error: ErrorIcon,
    info: InfoIcon,
    removed: DeleteIcon,
    success: CheckIcon,
    warning: WarningIcon,
};

export function durationFor(tone: ToastTone): number {
    return TONE_DURATIONS[tone];
}

/**
 * Adds a notice, or folds it into the one on screen with the same key: the count goes up, the
 * latest text wins and the new `id` restarts the timer of the toast it lands on. Past the limit
 * the oldest is shut; the ones shut before are dropped here.
 */
export function enqueueToast(
    queue: readonly ToastSpec[],
    request: ToastRequest,
    id: string,
): readonly ToastSpec[] {
    const key = request.key ?? `${request.tone}:${request.title}`;
    const standing = queue.filter((toast) => toast.open);
    const present = standing.find((toast) => toast.key === key);

    if (present !== undefined) {
        const count = request.replaces === true ? 1 : present.count + 1;

        return standing.map((toast) =>
            toast === present ? { ...request, count, id, key, open: true } : toast,
        );
    }

    const next = [...standing, { ...request, count: 1, id, key, open: true }];
    const excess = next.length - VISIBLE_LIMIT;

    return next.map((toast, index) => (index < excess ? { ...toast, open: false } : toast));
}

/** Shuts one notice, leaving it listed so it can fade out. */
export function closeToast(queue: readonly ToastSpec[], id: string): readonly ToastSpec[] {
    return queue.map((toast) => (toast.id === id ? { ...toast, open: false } : toast));
}

/** Shuts every notice on screen. */
export function closeAllToasts(queue: readonly ToastSpec[]): readonly ToastSpec[] {
    return queue.map((toast) => ({ ...toast, open: false }));
}
