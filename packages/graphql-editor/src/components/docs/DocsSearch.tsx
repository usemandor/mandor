import { searchSchema } from '@mandor/graphql';
import { useMessages } from '@mandor/i18n';
import { isComposing, SearchInput, useRemembered } from '@mandor/ui';
import type { GraphQLSchema } from 'graphql';
import { useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';

import { useGraphqlEditor } from '../../hooks/useGraphqlEditor.js';
import { useSettled } from '../../hooks/useSettled.js';
import { searchRowsOf, type SearchRow } from '../../lib/search-rows-of.js';
import { trailNameOf } from '../../lib/trail-name-of.js';
import { stepHighlight } from '../../lib/step-highlight.js';
import { DocsSearchResults } from './DocsSearchResults.js';

/** How long the typing has to pause before the schema is searched, as GraphiQL waits. */
const SETTLE_MS = 200;

const NO_ROWS: readonly SearchRow[] = [];

type DocsSearchProps = {
    /** The type on screen: its own fields come first. Absent on the root. */
    current?: string | undefined;
    schema: GraphQLSchema;
};

/**
 * The search of the documentation, as GraphiQL has it: while the field holds the focus the
 * results hang under it — every type and field when it is empty — and the arrows and Enter pick
 * one without leaving the field. A type opens its page; a field or an argument, the page of the
 * field. The schema is only walked while the field is in use, once the typing settles.
 */
export function DocsSearch({ current, schema }: DocsSearchProps) {
    const labels = useMessages('graphql');
    const { docs } = useGraphqlEditor();
    const listId = useId();
    const line = useRef<HTMLSpanElement>(null);
    const field = useRef<HTMLDivElement>(null);
    const [text, setText] = useRemembered(`docs-search:${trailNameOf(docs.stack)}`, '');
    /** Whether the field holds the focus: the results show only then, as in GraphiQL. */
    const [open, setOpen] = useState(false);
    const [highlight, setHighlight] = useState(0);
    const settled = useSettled(text, SETTLE_MS);
    const rows = useMemo(
        () => (open ? searchRowsOf(searchSchema(schema, settled, current)) : NO_ROWS),
        [current, open, schema, settled],
    );
    const active = rows[Math.min(highlight, rows.length - 1)];

    function openRow(row: SearchRow): void {
        const { field, type } = row.opens;

        if (field === undefined) {
            docs.showType(type);

            return;
        }

        docs.showField(type, field);
    }

    function onKeys(event: KeyboardEvent<HTMLDivElement>): void {
        const answer = new Map<string, () => void>([
            [
                'Enter',
                () => {
                    if (active !== undefined) {
                        openRow(active);
                    }
                },
            ],
            [
                'Escape',
                () => {
                    line.current?.blur();
                },
            ],
        ]).get(event.key);
        const moved = stepHighlight(event.key, highlight, rows.length);

        if (isComposing(event)) {
            return;
        }

        if (answer !== undefined) {
            event.preventDefault();
            answer();

            return;
        }

        if (moved === null) {
            return;
        }

        event.preventDefault();
        setHighlight(moved);
    }

    return (
        <div
            className="flex min-w-0 flex-1 items-center"
            data-part="docs-search"
            onBlur={() => {
                setOpen(false);
            }}
            onFocus={() => {
                setOpen(true);
            }}
            onKeyDownCapture={onKeys}
            ref={field}
        >
            <SearchInput
                activeDescendant={
                    open && active !== undefined ? `${listId}-${active.key}` : undefined
                }
                className="flex-1"
                controls={listId}
                editableRef={line}
                label={labels('docsSearch')}
                onValueChange={(value) => {
                    setText(value);
                    setHighlight(0);
                }}
                placeholder={labels('docsSearchPlaceholder')}
                value={text}
            />
            <DocsSearchResults
                active={active?.key}
                anchor={field}
                listId={listId}
                onOpen={openRow}
                open={open}
                rows={rows}
            />
        </div>
    );
}
