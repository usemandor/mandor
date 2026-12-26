import type { PropsWithChildren } from 'react';

import { usePageEntry } from './page-shape.js';

/** A line that only a narrow row shows: it has no column left to say it in. A card never does. */
export function EntryNarrowNote({ children }: PropsWithChildren) {
    const { shape } = usePageEntry();

    if (shape !== 'list') {
        return null;
    }

    return (
        <span
            className="hidden min-w-0 items-center gap-gap-icon-text text-sm @max-page-narrow:flex"
            data-part="entry-narrow-note"
        >
            {children}
        </span>
    );
}
