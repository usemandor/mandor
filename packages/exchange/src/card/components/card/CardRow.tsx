import { use, type PropsWithChildren } from 'react';

import { CardRowContext } from './card-row-context.js';

type CardRowProps = PropsWithChildren<{
    state: string;
}>;

/** One row of the list of a card, where that list says it stands. */
export function CardRow({ children, state }: CardRowProps) {
    const { count, index, measure, start } = use(CardRowContext);

    return (
        <li
            aria-posinset={index + 1}
            aria-setsize={count}
            data-index={index}
            data-offset={`${String(start)}px`}
            data-part="card-row"
            data-state={state}
            ref={measure}
        >
            {children}
        </li>
    );
}
