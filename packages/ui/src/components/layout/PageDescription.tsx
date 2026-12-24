import type { PropsWithChildren } from 'react';

/** The sentence that says what the page holds, on a line of its own under the title. */
export function PageDescription({ children }: PropsWithChildren) {
    return (
        <p
            className="order-last basis-full text-sm text-text-secondary"
            data-part="page-description"
        >
            {children}
        </p>
    );
}
