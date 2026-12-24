import { useMessages } from '@mandor/i18n';
import { ListRow, Popover, PopoverList, RowLabel } from '@mandor/ui';
import { useEffect, type PropsWithChildren, type RefObject } from 'react';

import type { SearchRow } from '../../lib/search-rows-of.js';

type DocsSearchResultsProps = {
    /** The key of the line the arrows stand on. */
    active: string | undefined;
    /** The field the list hangs from. */
    anchor: RefObject<HTMLElement | null>;
    listId: string;
    /** Whether the field holds the focus: the list hangs under it only then. */
    open: boolean;
    rows: readonly SearchRow[];
    onOpen: (row: SearchRow) => void;
};

/**
 * What a search found, hung from the field over the editors and the documentation, never over the
 * rail beside them, so it is read however small the documentation is: the fields of the type on
 * screen first and, under «Other results», the rest. The focus never leaves the field, so the
 * arrows keep walking and the list stays open.
 */
export function DocsSearchResults({
    active,
    anchor,
    listId,
    onOpen,
    open,
    rows,
}: DocsSearchResultsProps) {
    const labels = useMessages('graphql');
    const within = rows.filter((row) => !row.other);
    const other = rows.filter((row) => row.other);

    // The line the arrows reach stays in view; the focus stays in the field.
    useEffect(() => {
        document.getElementById(`${listId}-${String(active)}`)?.scrollIntoView({
            block: 'nearest',
        });
    }, [active, listId, open]);

    if (!open) {
        return null;
    }

    return (
        <Popover anchor={anchor} modal={false} open>
            <PopoverList
                id={listId}
                label={labels('docsResults')}
                within={anchor.current?.closest('[data-part="split-pane"]')}
            >
                <DocsNoResults shown={rows.length === 0} />
                <DocsResultLines active={active} listId={listId} onOpen={onOpen} rows={within} />
                <DocsOtherResults apart={within.length > 0 && other.length > 0}>
                    <DocsResultLines active={active} listId={listId} onOpen={onOpen} rows={other} />
                </DocsOtherResults>
            </PopoverList>
        </Popover>
    );
}

type DocsResultLinesProps = Omit<DocsSearchResultsProps, 'anchor' | 'open'>;

/** One line per result, named after it so the field can point at the one the arrows are on. */
function DocsResultLines({ active, listId, onOpen, rows }: DocsResultLinesProps) {
    return rows.map((row) => (
        <ListRow
            id={`${listId}-${row.key}`}
            key={row.key}
            onSelect={() => {
                onOpen(row);
            }}
            selected={row.key === active}
            tabIndex={-1}
        >
            <RowLabel className="font-mono text-xs">{row.label}</RowLabel>
        </ListRow>
    ));
}

function DocsNoResults({ shown }: { shown: boolean }) {
    const labels = useMessages('graphql');

    if (!shown) {
        return null;
    }

    return (
        <span className="block px-pad-control py-1 text-sm text-text-secondary">
            {labels('docsNoResults')}
        </span>
    );
}

/** The rest of the results, set apart under their name only when the type on screen had some. */
function DocsOtherResults({ apart, children }: PropsWithChildren<{ apart: boolean }>) {
    const labels = useMessages('graphql');

    if (!apart) {
        return children;
    }

    return (
        <div
            aria-label={labels('docsOtherResults')}
            className="mt-1 border-t border-border-subtle pt-1"
            role="group"
        >
            <span className="block px-pad-control py-1 text-2xs font-medium text-text-secondary uppercase">
                {labels('docsOtherResults')}
            </span>
            {children}
        </div>
    );
}
