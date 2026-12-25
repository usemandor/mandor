import type { PropsWithChildren } from 'react';

/** The column of the checkboxes, which every line of the list keeps so that the names line up. */
export function LineMark({ children }: PropsWithChildren) {
    return (
        <span
            className="flex w-6 shrink-0 items-center justify-center ps-2 text-text-secondary"
            data-part="line-mark"
        >
            {children}
        </span>
    );
}
