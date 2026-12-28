import { useMessages } from '@mandor/i18n';
import { Button, cn } from '@mandor/ui';

import { useConflictFile } from '../../hooks/useConflictFile.js';
import { conflictsPageStore } from '../../lib/conflicts-page-store.js';
import type { ClashSide, FlatRow, SideDeed } from '../../lib/flat-row.js';
import { sectionTitle } from '../../lib/section-title.js';
import { takeKeys } from '../../lib/take-keys.js';

const FILLS: Readonly<Record<ClashSide, string>> = {
    ours: 'border-t border-border-subtle bg-surface-info-tint',
    theirs: 'border-b border-border-subtle bg-surface-iris-tint',
};

const DEEDS = {
    ours: { edited: 'youEdited', deleted: 'youDeleted' },
    theirs: { edited: 'theyEdited', deleted: 'theyDeleted' },
} as const;

type ConflictBandRowProps = { row: FlatRow<'band'> };

/** The head of a side of a clash: whose it is, what it did and the way to take it. */
export function ConflictBandRow({ row }: ConflictBandRowProps) {
    const messages = useMessages('conflicts');
    const { theirs } = useConflictFile();
    const incoming = theirs === '' ? messages('incoming') : messages('theirs', { name: theirs });
    const titles: Record<ClashSide, string> = { ours: messages('mine'), theirs: incoming };

    return (
        <div
            className={cn(
                'flex min-w-0 flex-wrap items-center gap-gap-control px-pad-panel py-1',
                FILLS[row.side],
            )}
            data-part="conflict-band-row"
            data-side={row.side}
        >
            <span className="text-xs font-semibold text-text-primary">{titles[row.side]}</span>
            <span className="text-xs text-text-secondary">
                {messages(DEEDS[row.side][row.deed])}
            </span>
            <span className="ms-auto flex shrink-0 items-center gap-gap-tight">
                <TakeButton deed={row.deed} row={row} />
                <TakeBoth row={row} />
            </span>
        </div>
    );
}

type TakeButtonProps = { deed: SideDeed; row: FlatRow<'band'> };

/** A side that deleted is taken by deleting; one that edited what was deleted, by keeping it. */
function TakeButton({ deed, row }: TakeButtonProps) {
    const messages = useMessages('conflicts');
    const { id, theirs, focusRow } = useConflictFile();
    const part = sectionTitle(messages, row.part);
    const whole = row.part === 'file';
    const unnamed = theirs === '';
    const [word, spoken] = takeKeys(row.side, deed, whole, unnamed);

    return (
        <Button
            aria-label={messages(spoken, { part, name: theirs })}
            onClick={() => {
                focusRow(row.key.replace(/:band:(ours|theirs)$/, ':chosen'));
                conflictsPageStore.getState().choose(id, row.units, row.side);
            }}
            size="sm"
            variant="ghost"
        >
            {messages(word, { name: theirs })}
        </Button>
    );
}

/** Texts can keep the two sides, one after the other. */
function TakeBoth({ row }: { row: FlatRow<'band'> }) {
    const messages = useMessages('conflicts');
    const { id, focusRow } = useConflictFile();

    if (row.side !== 'ours' || !row.canBoth) {
        return null;
    }

    return (
        <Button
            aria-label={messages('useBothIn', { part: sectionTitle(messages, row.part) })}
            onClick={() => {
                focusRow(row.key.replace(/:band:ours$/, ':chosen'));
                conflictsPageStore.getState().choose(id, row.units, 'both');
            }}
            size="sm"
            variant="ghost"
        >
            {messages('useBoth')}
        </Button>
    );
}
