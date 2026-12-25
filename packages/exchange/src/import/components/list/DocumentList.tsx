import { useMessages } from '@mandor/i18n';
import { StatusText, Tree } from '@mandor/ui';
import { useMemo, type ComponentType } from 'react';
import { useStore } from 'zustand';

import { useListedRows } from '../../hooks/useListedRows.js';
import { importRowsStore } from '../../import-rows-store.js';
import { documentGroups } from '../../lib/document-groups.js';
import { documentLines, type DocumentLine } from '../../lib/document-lines.js';
import { DocumentRow } from './DocumentRow.js';
import { FormatRow } from './FormatRow.js';
import { TornRow } from './TornRow.js';
import { UnreadableRow } from './UnreadableRow.js';

const LINES: Record<DocumentLine['kind'], ComponentType<DocumentLine>> = {
    document: DocumentRow,
    format: FormatRow,
    torn: TornRow,
    'unreadable-group': UnreadableRow,
};

type DocumentListProps = {
    filter: string;
    /** The formats of the app, in the order their groups stand. */
    formats: readonly string[];
};

/**
 * The documents to import as one list of choices, grouped by format: the tabulator stops once in
 * it, the arrows walk it, space and Enter mark, and only the lines on screen are drawn.
 */
export function DocumentList({ filter, formats }: DocumentListProps) {
    const rows = useListedRows();
    const byId = useStore(importRowsStore, (state) => state.byId);
    const lines = useMemo(
        () => documentLines(documentGroups(rows, formats), byId, filter),
        [byId, filter, formats, rows],
    );

    return (
        <div
            className="flex min-h-0 flex-1 flex-col rounded-panel border border-border-subtle p-1.5 in-data-dropping:border-solid-accent in-data-dropping:bg-surface-accent-tint"
            data-part="import-list"
        >
            <DocumentLines lines={lines} />
        </div>
    );
}

/** The lines, or that nothing goes by what was typed: there is always one or the other. */
function DocumentLines({ lines }: { lines: readonly DocumentLine[] }) {
    const messages = useMessages('import');
    const toggle = useStore(importRowsStore, (state) => state.toggle);

    if (lines.length === 0) {
        return (
            <StatusText className="m-auto text-text-secondary">
                {messages('nothingNamed')}
            </StatusText>
        );
    }

    return (
        <Tree
            flat
            label={messages('tree')}
            lines={lines}
            onActivate={(id) => {
                toggle(lines.find((line) => line.id === id)?.documents ?? []);
            }}
            onExpandedChange={() => undefined}
        >
            {lines.map((line) => {
                const Line = LINES[line.kind];

                return (
                    <Line
                        documents={line.documents}
                        id={line.id}
                        key={line.id}
                        kind={line.kind}
                        level={line.level}
                        name={line.name}
                    />
                );
            })}
        </Tree>
    );
}
