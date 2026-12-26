import { type RefObject, useLayoutEffect } from 'react';

import { useRemembered } from '../../hooks/useRemembered.js';
import {
    resizedWeights,
    tableTemplateOf,
    type TableColumn,
    type TableWeights,
} from './table-columns.js';
import type { TableContextValue } from './table-context.js';

const STARTING_WEIGHTS: TableWeights = {};

/**
 * The columns of a table and the weights its edges were dragged to. It writes the tracks where
 * the stylesheet reads them, on the table itself, so the head and every row lay out on the same
 * grid; a drag lives as long as the table stands, or the tab that draws it.
 */
export function useTableColumns(
    columns: readonly TableColumn[],
    root: RefObject<HTMLTableElement | null>,
    label: string,
): TableContextValue {
    // Two tables of a tab may share a name, as the headers that go out and those that came.
    const first = columns.find((column) => column.kind === 'fluid');
    const [weights, setWeights] = useRemembered(
        `columns:${label}:${first?.id ?? ''}`,
        STARTING_WEIGHTS,
    );
    const template = tableTemplateOf(columns, weights);

    useLayoutEffect(() => {
        root.current?.style.setProperty('--table-columns', template);
    }, [root, template]);

    return {
        columns,
        resize: (drag) => {
            setWeights((current) => resizedWeights(columns, current, drag));
        },
    };
}
