import type { PropsWithChildren } from 'react';

/** The band over the list of a sheet of exchange: what narrows the list, and what acts on it. */
export function SheetBar({ children }: PropsWithChildren) {
    return (
        <div className="flex shrink-0 items-center gap-gap-control" data-part="sheet-bar">
            {children}
        </div>
    );
}
