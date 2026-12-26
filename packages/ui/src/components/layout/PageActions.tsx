import type { PropsWithChildren } from 'react';

/**
 * What acts on a whole page, at the end of its head. A narrow page puts it on a line of its own
 * under the sentence, lined up with it.
 */
export function PageActions({ children }: PropsWithChildren) {
    return (
        <div
            className="col-start-3 row-span-2 row-start-1 flex items-center gap-gap-control @max-page-narrow:col-start-2 @max-page-narrow:row-span-1 @max-page-narrow:row-start-3 @max-page-narrow:mt-3"
            data-part="page-actions"
        >
            {children}
        </div>
    );
}
