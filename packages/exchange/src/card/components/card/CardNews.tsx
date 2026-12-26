import type { PropsWithChildren } from 'react';

type CardNewsProps = PropsWithChildren<{
    card: string;
}>;

/**
 * What is read aloud about a card: that it started, that something went wrong and that it ended.
 * Never a row, which would talk over whoever goes on working.
 */
export function CardNews({ card, children }: CardNewsProps) {
    return (
        <p aria-live="polite" className="sr-only" data-card={card} data-part="card-news">
            {children}
        </p>
    );
}
