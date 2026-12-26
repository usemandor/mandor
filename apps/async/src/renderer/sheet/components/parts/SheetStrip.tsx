import type { PropsWithChildren } from 'react';

/** The row of the parts, with what the open one offers at its end. */
export function SheetStrip({ children }: PropsWithChildren) {
    return (
        // band-policy: column-line — stands on the edges of the sheet's column, as its box does.
        <div
            className="flex h-control shrink-0 items-center gap-gap-control"
            data-part="sheet-strip"
        >
            {children}
        </div>
    );
}
