import { Icon, type IconName } from '@mandor/icons';
import { Button, cn } from '@mandor/ui';
import type { PropsWithChildren } from 'react';

type CardStatusButtonProps = PropsWithChildren<{
    card: string;
    glyph: IconName;
    /** The card is away. */
    hidden: boolean;
    onFlip: () => void;
}>;

/** A glyph that says something of itself: the fault is read in its color, the wait turns. */
const MARKS: Partial<Record<IconName, { className: string; spin: '' | undefined }>> = {
    error: { className: 'text-text-error', spin: undefined },
    loading: { className: '', spin: '' },
};

/** The piece of the status line that brings a card out and puts it away, in few words. */
export function CardStatusButton({ card, children, glyph, hidden, onFlip }: CardStatusButtonProps) {
    return (
        <Button
            aria-expanded={!hidden}
            className={cn('text-xs tabular-nums', !hidden && 'bg-surface-selected')}
            data-card={card}
            data-part="card-status"
            onClick={onFlip}
            size="sm"
            variant="ghost"
        >
            <span
                aria-hidden="true"
                className={cn('flex items-center', MARKS[glyph]?.className)}
                data-spin={MARKS[glyph]?.spin}
            >
                <Icon name={glyph} size="sm" />
            </span>
            {children}
        </Button>
    );
}
