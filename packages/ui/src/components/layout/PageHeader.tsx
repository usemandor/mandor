import type { PropsWithChildren } from 'react';

/**
 * The head of a page of the window: its title, the sentence under it and what acts on the page.
 * It takes them in that order. The row wraps only for the sentence, which asks for a whole line:
 * the title takes what the actions leave, so they never wrap or drop.
 */
export function PageHeader({ children }: PropsWithChildren) {
    return (
        <header
            className="flex flex-wrap items-center gap-x-gap-control gap-y-gap-tight"
            data-part="page-header"
        >
            {children}
        </header>
    );
}
