import type { PropsWithChildren } from 'react';

/** The column of the sheet. It never scrolls: what does not fit scrolls inside its own part. */
export function SheetPage({ children }: PropsWithChildren) {
    return (
        <div className="mx-auto flex h-full w-full max-w-reading flex-col" data-part="sheet-page">
            {children}
        </div>
    );
}
