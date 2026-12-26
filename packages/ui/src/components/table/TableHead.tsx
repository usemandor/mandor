import type { PropsWithChildren } from 'react';

/**
 * The head of a table: one row of `TableHeaderCell`, and the `TableTools` last. It stays in
 * sight while the rows scroll under it. Its names speak quieter than the rows they name, and
 * heavier: the weight alone tells them from a row, with no ground nor line of their own.
 */
export function TableHead({ children }: PropsWithChildren) {
    return (
        <thead className="text-xs text-text-secondary" data-part="table-head">
            <tr>{children}</tr>
        </thead>
    );
}
