import { useMessages } from '@mandor/i18n';
import { ChevronDownIcon } from '@mandor/icons';
import { Button } from '@mandor/ui';

import type { FlatRow } from '../../lib/flat-row.js';

type ConflictFoldRowProps = {
    row: FlatRow<'fold'>;
    onOpen: (fold: string) => void;
};

/** A stretch where nothing happened, hidden until somebody asks for it. */
export function ConflictFoldRow({ row, onOpen }: ConflictFoldRowProps) {
    const messages = useMessages('conflicts');

    return (
        <div className="px-pad-panel py-1" data-part="conflict-fold-row">
            <Button
                onClick={() => {
                    onOpen(row.fold);
                }}
                size="sm"
                variant="ghost"
            >
                <ChevronDownIcon size="sm" />
                {messages('folded', { count: row.count })}
            </Button>
        </div>
    );
}
