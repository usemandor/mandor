import { useMessages } from '@mandor/i18n';

import type { FlatRow } from '../../lib/flat-row.js';
import { sectionTitle } from '../../lib/section-title.js';

type ConflictPartRowProps = { row: FlatRow<'part'> };

/** The heading of a part of the file. */
export function ConflictPartRow({ row }: ConflictPartRowProps) {
    const messages = useMessages('conflicts');

    return (
        <h2
            className="px-pad-panel pt-3 pb-1 text-xs font-semibold text-text-secondary"
            data-part="conflict-part-row"
        >
            {sectionTitle(messages, row.name)}
        </h2>
    );
}
