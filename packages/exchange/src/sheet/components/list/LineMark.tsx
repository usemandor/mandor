import type { PropsWithChildren } from 'react';

/** The first column of a line of a sheet of exchange: its box, or the glyph in its place. */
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
