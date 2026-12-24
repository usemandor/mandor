import type { PropsWithChildren } from 'react';

/** The mark of a page, beside its title and its sentence. */
export function PageIcon({ children }: PropsWithChildren) {
    return (
        <span
            aria-hidden="true"
            className="col-start-1 row-span-2 row-start-1 flex items-center text-text-accent"
            data-part="page-icon"
        >
            {children}
        </span>
    );
}
