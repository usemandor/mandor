import { useRowWindow, walkWithin } from '@mandor/ui';
import { Children, useRef, type PropsWithChildren } from 'react';

import { useCardFollow } from '../../hooks/useCardFollow.js';
import { CardRowContext } from './card-row-context.js';

/** Up and down walk what can be pressed in the card: the rows that lead somewhere and retry. */
const walkCard = walkWithin('button');

type CardListProps = PropsWithChildren<{
    /** The ids of the rows, one per child and in the same order. */
    ids: readonly string[];
    /** Those that stay drawn wherever the list is scrolled to. */
    kept?: readonly string[] | undefined;
    label: string;
    /** How tall a row counts before it is drawn. */
    rowHeight: number;
    /** The index of the row being written; -1 when none is. */
    running: number;
}>;

const NONE: readonly string[] = [];

/**
 * The rows of a card, only the ones on screen in the DOM: a thousand cost what ten do. Its
 * children are the rows, one `CardRow` each.
 */
export function CardList({ children, ids, kept = NONE, label, rowHeight, running }: CardListProps) {
    const list = useRef<HTMLUListElement>(null);
    const rows = useRowWindow({
        count: ids.length,
        kept: kept.map((id) => ids.indexOf(id)),
        keyOf: (index) => ids[index] ?? index,
        rowHeight,
        scroller: () => list.current,
    });
    const letGo = useCardFollow(running, rows.scrollTo);
    const lines = Children.toArray(children);

    return (
        <ul
            aria-label={label}
            className="relative m-1.5 max-h-64 min-h-0 overflow-y-auto"
            data-part="card-list"
            data-total-size={`${String(rows.total)}px`}
            onKeyDown={(event) => {
                letGo();
                walkCard(event);
            }}
            onPointerDown={letGo}
            onWheel={letGo}
            ref={list}
        >
            {rows.drawn.map(({ index, key, start }) => (
                <CardRowContext
                    key={key}
                    value={{ count: ids.length, index, measure: rows.measure, start }}
                >
                    {lines[index]}
                </CardRowContext>
            ))}
        </ul>
    );
}
