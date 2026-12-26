import type { PropsWithChildren } from 'react';

import { PageShapeContext } from './page-shape.js';

/** The entries of a page as cards: as many to a line as fit at their narrowest. */
export function PageGrid({ children }: PropsWithChildren) {
    return (
        <PageShapeContext value="grid">
            <ul className="mt-3 grid grid-cols-page-cards gap-gap-group" data-part="page-grid">
                {children}
            </ul>
        </PageShapeContext>
    );
}
