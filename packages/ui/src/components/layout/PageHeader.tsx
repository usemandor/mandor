import type { PropsWithChildren } from 'react';

/**
 * The head of a page of the window in three columns: its icon, its title over the sentence that
 * says what it holds, and what acts on the page. The sentence never runs under the actions; a
 * narrow page drops the actions under the sentence instead.
 */
export function PageHeader({ children }: PropsWithChildren) {
    return (
        <header
            className="grid grid-cols-page-head items-center gap-x-gap-group"
            data-part="page-header"
        >
            {children}
        </header>
    );
}
