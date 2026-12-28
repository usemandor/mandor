import { Toast as ToastPrimitive } from 'radix-ui';

import { durationFor, type ToastSpec, type ToastTone } from '../../lib/toast-queue.js';

import { NoticeShape } from './NoticeShape.js';
import { NoticeAction } from './NoticeAction.js';
import { NoticeClose } from './NoticeClose.js';
import { NoticeDetail } from './NoticeDetail.js';
import { NoticeText } from './NoticeText.js';
import { NoticeTitle } from './NoticeTitle.js';

/** An error is announced at once, over what is being read; the rest wait their turn. */
const TONE_URGENCY: Record<ToastTone, 'background' | 'foreground'> = {
    error: 'foreground',
    info: 'background',
    removed: 'background',
    success: 'background',
    warning: 'background',
};

/** A layer that floats over the window: the edge and the shadow of a menu. Its round is in runtime.css. */
const ROOT_STYLES =
    'flex border border-border-subtle bg-surface-raised ps-pad-panel pe-pad-control shadow-popover';

type ToastItemProps = {
    closeLabel: string;
    onDismiss: (id: string) => void;
    toast: ToastSpec;
};

/**
 * One floating notice. Never the only copy of what it says: it cuts its title at two lines and its
 * detail at three, so it never grows into a wall, and the record of notices keeps them whole.
 */
export function ToastItem({ closeLabel, onDismiss, toast }: ToastItemProps) {
    return (
        <ToastPrimitive.Root
            className={ROOT_STYLES}
            data-part="toast"
            data-tone={toast.tone}
            duration={durationFor(toast.tone)}
            onOpenChange={(open) => {
                if (!open) {
                    onDismiss(toast.id);
                }
            }}
            open={toast.open}
            type={TONE_URGENCY[toast.tone]}
        >
            <NoticeShape tone={toast.tone}>
                <NoticeText>
                    <NoticeTitle count={toast.count}>
                        <ToastPrimitive.Title asChild>
                            <span className="line-clamp-2">{toast.title}</span>
                        </ToastPrimitive.Title>
                    </NoticeTitle>
                    <ToastDetail detail={toast.detail} />
                </NoticeText>
                <ToastAction action={toast.action} />
                <ToastPrimitive.Close asChild>
                    <NoticeClose label={closeLabel} />
                </ToastPrimitive.Close>
            </NoticeShape>
        </ToastPrimitive.Root>
    );
}

function ToastDetail({ detail }: { detail: ToastSpec['detail'] }) {
    if (detail === undefined) {
        return null;
    }

    return (
        <NoticeDetail>
            <ToastPrimitive.Description asChild>
                <span className="line-clamp-3">{detail}</span>
            </ToastPrimitive.Description>
        </NoticeDetail>
    );
}

function ToastAction({ action }: { action: ToastSpec['action'] }) {
    if (action === undefined) {
        return null;
    }

    return (
        <ToastPrimitive.Action altText={action.label} asChild>
            <NoticeAction onClick={action.onSelect}>{action.label}</NoticeAction>
        </ToastPrimitive.Action>
    );
}
