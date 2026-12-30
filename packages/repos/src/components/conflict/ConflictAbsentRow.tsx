import { useMessages } from '@mandor/i18n';
import { DiffGutter, DiffLine, type DiffTone } from '@mandor/ui';

import { useConflictFile } from '../../hooks/useConflictFile.js';
import type { ClashSide, FlatRow } from '../../lib/flat-row.js';

const TONES: Readonly<Record<ClashSide, DiffTone>> = { ours: 'mine', theirs: 'theirs' };

const DEEDS = { ours: 'youDeleted', theirs: 'whoDeleted' } as const;
const UNNAMED = { ours: 'youDeleted', theirs: 'whoDeletedUnnamed' } as const;

type ConflictAbsentRowProps = { row: FlatRow<'absent'> };

/** What stands where a side has nothing: it says who took it away. */
export function ConflictAbsentRow({ row }: ConflictAbsentRowProps) {
    const messages = useMessages('conflicts');
    const { theirs } = useConflictFile();
    const deeds = theirs === '' ? UNNAMED : DEEDS;
    const deed = messages(deeds[row.side], { name: theirs });

    return (
        <DiffLine tone={TONES[row.side]}>
            <DiffGutter />
            <span className="min-w-0 flex-1 text-text-secondary italic">
                {messages('gone')}: {deed}
            </span>
        </DiffLine>
    );
}
