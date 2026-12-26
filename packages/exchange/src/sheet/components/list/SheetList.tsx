import type { PropsWithChildren } from 'react';

/**
 * The box of the list of a sheet of exchange. It takes what the sheet leaves, so it keeps its
 * height whatever it holds, and it lights up while something is dropped on a sheet that takes it.
 */
export function SheetList({ children }: PropsWithChildren) {
    return (
        <div
            className="flex min-h-0 flex-1 flex-col rounded-panel border border-border-subtle p-1.5 in-data-dropping:border-solid-accent in-data-dropping:bg-surface-accent-tint"
            data-part="sheet-list"
        >
            {children}
        </div>
    );
}
