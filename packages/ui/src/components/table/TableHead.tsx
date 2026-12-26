import type { PropsWithChildren } from 'react';

/**
 * The head of a table: one row of `TableHeaderCell`, and the `TableTools` last. It stays in
 * sight while the rows scroll under it. Its names are smaller and heavier than what they name, and
 * the line under it is stronger than theirs, so it does not read as one more row.
 */
export function TableHead({ children }: PropsWithChildren) {
    return (
        <thead className="text-xs text-text-primary" data-part="table-head">
            <tr>{children}</tr>
        </thead>
    );
}
