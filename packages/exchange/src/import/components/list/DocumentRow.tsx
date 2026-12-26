import { useMessages } from '@mandor/i18n';
import { Icon, LoadingIcon, type IconName } from '@mandor/icons';
import type { ImportRow } from '@mandor/ipc';
import { Checkbox, RowLabel, TreeRow } from '@mandor/ui';
import { memo } from 'react';
import { useStore } from 'zustand';

import { importRowsStore } from '../../import-rows-store.js';
import { documentName, type DocumentLine } from '../../lib/document-lines.js';
import { DocumentNotes } from './DocumentNotes.js';
import { LineMark } from '../../../sheet/components/list/LineMark.js';
import { WaySelect } from './WaySelect.js';

/** The glyph of what a document holds. */
const HOLDS_ICONS: Record<NonNullable<ImportRow['holds']>, IconName> = {
    collection: 'collection',
    environment: 'environment',
    globals: 'globe',
    workspace: 'workspace',
};

/**
 * One document: in or out, what it holds, its name, and at the end what there is to say about it.
 * It reads its own row, so a change of another one leaves it as it is.
 */
export const DocumentRow = memo(
    function DocumentRow({ id }: DocumentLine) {
        const messages = useMessages('import');
        const row = useStore(importRowsStore, (state) => state.byId[id]);
        const checked = useStore(importRowsStore, (state) => !state.unchecked.has(id));
        const check = useStore(importRowsStore, (state) => state.check);

        if (row === undefined) {
            return null;
        }

        const name = documentName(row);
        const said = [
            row.here ? messages('here') : '',
            row.notes.length > 0 ? messages('notes', { count: row.notes.length }) : '',
        ];

        return (
            <TreeRow checked={checked} description={said.filter(Boolean).join(', ')}>
                <LineMark>
                    <Checkbox
                        checked={checked}
                        label={name}
                        onCheckedChange={(next) => {
                            check([id], next);
                        }}
                        onClick={(event) => {
                            event.stopPropagation();
                        }}
                    />
                </LineMark>
                <DocumentIcon holds={row.holds} reading={row.state === 'reading'} />
                <RowLabel className={checked ? undefined : 'text-text-secondary'}>{name}</RowLabel>
                <span
                    className="ms-auto flex shrink-0 items-center gap-gap-icon-text ps-2"
                    data-part="line-tail"
                >
                    <DocumentNotes id={id} />
                    <WaySelect id={id} />
                </span>
            </TreeRow>
        );
    },
    (before, after) => before.id === after.id,
);

/** What the document holds, or the ring that turns while it is read. */
function DocumentIcon({ holds, reading }: { holds: ImportRow['holds']; reading: boolean }) {
    if (reading) {
        return (
            <span
                className="flex shrink-0 items-center text-text-secondary"
                data-part="line-icon"
                data-spin
            >
                <LoadingIcon />
            </span>
        );
    }

    return (
        <span className="flex shrink-0 items-center text-text-secondary" data-part="line-icon">
            <Icon name={HOLDS_ICONS[holds ?? 'collection']} />
        </span>
    );
}
