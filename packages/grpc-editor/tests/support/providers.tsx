import { MessagesProvider } from '@mandor/i18n';
import { ToastProvider, TooltipProvider, type ToastRequest } from '@mandor/ui';
import type { PropsWithChildren } from 'react';

type ProvidersProps = PropsWithChildren<{
    /** Hears every toast the tree raises, for a test that reads what it was asked to say. */
    onNotify?: ((request: ToastRequest) => void) | undefined;
}>;

/** What the parts of the editor are mounted under, in English. */
export function Providers({ children, onNotify }: ProvidersProps) {
    return (
        <MessagesProvider preferences={{ language: 'en' }}>
            <TooltipProvider>
                <ToastProvider
                    messages={{ close: 'Close', label: 'Notice', region: 'Notices' }}
                    onNotify={onNotify}
                >
                    {children}
                </ToastProvider>
            </TooltipProvider>
        </MessagesProvider>
    );
}
