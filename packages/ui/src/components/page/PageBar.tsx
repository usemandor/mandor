import type { PropsWithChildren } from 'react';

/** The line between the head of a page and its entries: what narrows them and how they show. */
export function PageBar({ children }: PropsWithChildren) {
    return (
        // band-policy: it starts and ends where the box of the entries below it does.
        <div className="mt-7 flex h-control items-center gap-gap-control" data-part="page-bar">
            {children}
        </div>
    );
}
