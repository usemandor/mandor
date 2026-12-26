import type { PropsWithChildren } from 'react';

type CardHeaderProps = PropsWithChildren<{
    /** How far it has gone, when a count says something. */
    count: string | null;
    title: string;
}>;

/** What a card is about, how far it has gone, and what can be done with the whole of it. */
export function CardHeader({ children, count, title }: CardHeaderProps) {
    return (
        <header
            className="flex h-header shrink-0 items-center gap-gap-control ps-gap-group pe-pad-control"
            data-part="card-header"
        >
            <strong className="text-sm font-semibold">{title}</strong>
            <span className="text-sm text-text-secondary tabular-nums">{count}</span>
            <span className="ms-auto flex items-center gap-gap-tight">{children}</span>
        </header>
    );
}
