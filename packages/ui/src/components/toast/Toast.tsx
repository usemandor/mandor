import { Toast as ToastPrimitive } from 'radix-ui';
import { useCallback, useMemo, useRef, useState, type PropsWithChildren } from 'react';

import { ToastContext, type ToastApi } from '../../hooks/useToast.js';
import { SWIPE_OF_POSITION, type ToastPosition } from '../../lib/toast-position.js';
import {
    closeAllToasts,
    closeToast,
    enqueueToast,
    type ToastRequest,
    type ToastSpec,
} from '../../lib/toast-queue.js';

import { ToastItem } from './ToastItem.js';

type ToastMessages = {
    close: string;
    /** What one notice is called when it is announced. */
    label: string;
    /** What the region of the notices is called, to who reaches it without seeing it. */
    region: string;
};

type ToastProviderProps = PropsWithChildren<{
    /** While the record of notices is open nothing floats: it is already being read there. */
    held?: boolean | undefined;
    messages: ToastMessages;
    position?: ToastPosition | undefined;
    /** Hears every notice, folded or not: the keeper of the record is not the stack. */
    onNotify?: ((request: ToastRequest) => void) | undefined;
}>;

/**
 * The only ephemeral channel of the app. Anything that has to survive a blink belongs to the
 * activity log instead, so a toast is always a second copy and never the record itself.
 */
export function ToastProvider({
    children,
    held = false,
    messages,
    position = 'bottom-right',
    onNotify,
}: ToastProviderProps) {
    const [queue, setQueue] = useState<readonly ToastSpec[]>([]);
    const issued = useRef(0);

    // Settled while rendering, so a notice raised while held never reaches the screen.
    if (held && queue.some((toast) => toast.open)) {
        setQueue(closeAllToasts);
    }

    const dismiss = useCallback((id: string) => {
        setQueue((current) => closeToast(current, id));
    }, []);

    const notify = useCallback(
        (request: ToastRequest) => {
            issued.current += 1;

            const id = `toast-${String(issued.current)}`;

            setQueue((current) => enqueueToast(current, request, id));
            onNotify?.(request);

            return id;
        },
        [onNotify],
    );

    const api = useMemo<ToastApi>(() => ({ dismiss, notify }), [dismiss, notify]);

    return (
        <ToastContext.Provider value={api}>
            <ToastPrimitive.Provider
                label={messages.label}
                swipeDirection={SWIPE_OF_POSITION[position]}
            >
                {children}
                <ToastPrimitive.Viewport
                    className="z-toast"
                    data-part="toast-viewport"
                    data-position={position}
                    label={`${messages.region} ({hotkey})`}
                >
                    {queue.map((toast) => (
                        <ToastItem
                            closeLabel={messages.close}
                            key={toast.id}
                            onDismiss={dismiss}
                            toast={toast}
                        />
                    ))}
                </ToastPrimitive.Viewport>
            </ToastPrimitive.Provider>
        </ToastContext.Provider>
    );
}
