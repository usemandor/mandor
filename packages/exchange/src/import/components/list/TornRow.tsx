import { useMessages } from '@mandor/i18n';
import { CircleSlashIcon } from '@mandor/icons';
import { RowLabel, Tooltip, TreeRow } from '@mandor/ui';
import { useStore } from 'zustand';

import { importRowsStore } from '../../import-rows-store.js';
import type { DocumentLine } from '../../lib/document-lines.js';
import { problemWords } from '../../lib/problem-words.js';
import { LineMark } from '../../../sheet/components/list/LineMark.js';

/** A document that cannot be read: its file, and why, with nothing to mark. */
export function TornRow({ id, name }: DocumentLine) {
    const messages = useMessages('import');
    const problem = useStore(importRowsStore, (state) => state.byId[id]?.problem ?? null);
    const reason = problemWords(messages, problem ?? { code: 'unknown' });

    return (
        <TreeRow description={reason} unavailable>
            <LineMark>
                <CircleSlashIcon size="sm" />
            </LineMark>
            <RowLabel className="text-text-secondary">{name}</RowLabel>
            <Tooltip content={reason} whenCut>
                <span
                    aria-hidden
                    className="ms-auto max-w-3/5 min-w-0 truncate ps-2 text-xs text-text-secondary"
                    data-part="line-reason"
                >
                    {reason}
                </span>
            </Tooltip>
        </TreeRow>
    );
}
