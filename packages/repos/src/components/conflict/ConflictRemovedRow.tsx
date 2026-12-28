import { useMessages } from '@mandor/i18n';
import { DiffGutter, DiffLine } from '@mandor/ui';

import type { FlatRow } from '../../lib/flat-row.js';

type ConflictRemovedRowProps = { row: FlatRow<'removed'> };

/** A whole file taken away says it will be; a line of it only that it is not there. */
const WORDS: Readonly<Record<string, 'willBeDeleted'>> = { file: 'willBeDeleted' };

/** What stands where the pick leaves nothing. */
export function ConflictRemovedRow({ row }: ConflictRemovedRowProps) {
    const messages = useMessages('conflicts');

    return (
        <div data-part="conflict-removed-row">
            <DiffLine>
                <DiffGutter />
                <span className="min-w-0 flex-1 text-text-secondary italic">
                    {messages(WORDS[row.part] ?? 'gone')}
                </span>
            </DiffLine>
        </div>
    );
}
