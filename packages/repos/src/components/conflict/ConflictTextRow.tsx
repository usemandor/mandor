import { useMessages } from '@mandor/i18n';
import { DiffGutter, DiffLine } from '@mandor/ui';

import type { FlatRow } from '../../lib/flat-row.js';
import { LineText } from '../view/LineText.js';

type ConflictTextRowProps = { row: FlatRow<'line'> };

/** A line nobody has to answer: untouched, or one that came together on its own. */
export function ConflictTextRow({ row }: ConflictTextRowProps) {
    const messages = useMessages('conflicts');

    return (
        <DiffLine tone={row.added ? 'added' : 'plain'}>
            <DiffGutter>{row.added ? '+' : row.at}</DiffGutter>
            <LineText line={row.line} />
            <span className="sr-only">{row.added ? messages('merged') : ''}</span>
        </DiffLine>
    );
}
