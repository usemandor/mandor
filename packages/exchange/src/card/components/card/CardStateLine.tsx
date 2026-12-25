import { CircleIcon, LoadingIcon } from '@mandor/icons';
import { cn, RowLabel } from '@mandor/ui';
import type { ComponentType } from 'react';

import { CardDoneMark } from './CardDoneMark.js';

/** Where a row of a card stands while there is nothing to press on it. */
type CardLineState = 'done' | 'running' | 'waiting';

/** A ring that turns for the one being written. */
function RunningMark() {
    return (
        <span
            aria-hidden="true"
            className="flex size-4 shrink-0 items-center justify-center text-text-secondary"
            data-spin=""
        >
            <LoadingIcon size="sm" />
        </span>
    );
}

/** An empty circle for the one that waits. */
function WaitingMark() {
    return (
        <span
            aria-hidden="true"
            className="flex size-4 shrink-0 items-center justify-center text-text-secondary"
        >
            <CircleIcon size="sm" />
        </span>
    );
}

const LOOKS: Readonly<Record<CardLineState, { Mark: ComponentType; line: string; name: string }>> =
    {
        done: { Mark: CardDoneMark, line: 'text-text-secondary', name: '' },
        running: { Mark: RunningMark, line: '', name: '' },
        waiting: { Mark: WaitingMark, line: '', name: 'text-text-secondary' },
    };

type CardStateLineProps = {
    name: string;
    /** The state in words: the mark is a glyph. */
    said: string;
    state: CardLineState;
};

/** A row that is only read: its mark, its name, and its state for who does not see it. */
export function CardStateLine({ name, said, state }: CardStateLineProps) {
    const { Mark, line, name: tone } = LOOKS[state];

    return (
        <div
            className={cn(
                'flex min-h-crumb items-center gap-gap-icon-text border border-transparent ps-2.5 pe-1 text-sm',
                line,
            )}
            data-part="card-line"
        >
            <Mark />
            <RowLabel className={tone}>{name}</RowLabel>
            <span className="sr-only">{said}</span>
        </div>
    );
}
