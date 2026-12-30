import type { PropsWithChildren } from 'react';

/** Under the header of a change: its files beside the difference, or over it when narrow. */
export function ChangeBody({ children }: PropsWithChildren) {
    return (
        <div className="@container flex min-h-0 flex-1 flex-col" data-part="change-body">
            <div className="flex min-h-0 flex-1 flex-col gap-gap-gutter @xl:flex-row">
                {children}
            </div>
        </div>
    );
}
