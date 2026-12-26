import type { PropsWithChildren } from 'react';

/** The sentence that says what the page holds, under its title and in the same column. */
export function PageDescription({ children }: PropsWithChildren) {
    return (
        <p
            className="col-start-2 row-start-2 mt-0.5 min-w-0 pe-2 text-md text-balance text-text-secondary"
            data-part="page-description"
        >
            {children}
        </p>
    );
}
