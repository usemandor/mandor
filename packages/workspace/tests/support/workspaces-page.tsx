import { MessagesProvider } from '@mandor/i18n';
import type { ListedWorkspace } from '@mandor/ipc';
import { ToastProvider, TooltipProvider } from '@mandor/ui';
import { fireEvent, screen } from '@testing-library/react';
import type { PropsWithChildren } from 'react';

const TOAST_WORDS = { close: 'Close', label: 'Notice', region: 'Notices' };

export function PageProviders({ children }: PropsWithChildren) {
    return (
        <MessagesProvider preferences={{ language: 'en' }}>
            <TooltipProvider>
                <ToastProvider messages={TOAST_WORDS}>{children}</ToastProvider>
            </TooltipProvider>
        </MessagesProvider>
    );
}

/** A workspace as the list has it, named after its id. */
export function listed(name: string): ListedWorkspace {
    return {
        contents: null,
        id: name.toLowerCase(),
        kind: 'async',
        modifiedAt: null,
        name,
    };
}

/** Types over what the filter of the page says. */
export function filterBy(text: string): void {
    const field = screen.getByRole('searchbox', { name: 'Filter' });

    field.textContent = text;
    fireEvent.input(field);
}
