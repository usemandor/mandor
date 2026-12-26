import type { PropsWithChildren } from 'react';

import { PageShapeContext } from './page-shape.js';

/** The entries of a page as rows: one box, a faint line between one row and the next. */
export function PageList({ children }: PropsWithChildren) {
    return (
        <PageShapeContext value="list">
            <ul
                className="mt-3 divide-y divide-border-subtle overflow-hidden rounded-panel border border-border-subtle"
                data-part="page-list"
            >
                {children}
            </ul>
        </PageShapeContext>
    );
}
