import { useMessages } from '@mandor/i18n';
import type { Origin } from '@mandor/schema';
import { matchesFilter } from '@mandor/shell';
import { PageNoMatch, useRemembered } from '@mandor/ui';

import {
    keepsHealth,
    originHealthOf,
    type OriginCheckState,
    type OriginStateFilter,
} from '../../lib/origin-health.js';
import { OriginBar } from './OriginBar.js';
import { OriginCount } from './OriginCount.js';
import { OriginEntries, type OriginEntryActions } from './OriginEntries.js';

type OriginListingProps = {
    origins: readonly Origin[];
    checks: Readonly<Record<string, OriginCheckState>>;
    renamingId: string | null;
    actions: OriginEntryActions;
};

/** The origins of the page: the bar that narrows them, the entries and their count. */
export function OriginListing({ origins, checks, renamingId, actions }: OriginListingProps) {
    const [query, setQuery] = useRemembered('origin-query', '');
    const [filter, setFilter] = useRemembered<OriginStateFilter>('origin-filter', 'all');

    // `Local` is always there: an empty list is one that has not been read yet.
    if (origins.length === 0) {
        return null;
    }

    return (
        <>
            <OriginBar
                filter={filter}
                onFilterChange={setFilter}
                onQueryChange={setQuery}
                query={query}
            />
            <OriginResults
                actions={actions}
                checks={checks}
                filter={filter}
                onClear={() => {
                    setQuery('');
                    setFilter('all');
                }}
                origins={origins}
                query={query}
                renamingId={renamingId}
            />
        </>
    );
}

type OriginResultsProps = OriginListingProps & {
    query: string;
    filter: OriginStateFilter;
    onClear: () => void;
};

function OriginResults({
    query,
    filter,
    onClear,
    origins,
    checks,
    ...entries
}: OriginResultsProps) {
    const messages = useMessages('origins');
    const shell = useMessages('shell');
    const matching = origins.filter(
        (origin) =>
            matchesFilter(query, [origin.name, origin.url ?? '']) &&
            keepsHealth(filter, originHealthOf(origin, checks[origin.id])),
    );

    if (matching.length === 0) {
        return (
            <PageNoMatch
                clearLabel={shell('pageClearFilter')}
                message={messages('noMatch')}
                onClear={onClear}
            />
        );
    }

    return (
        <>
            <OriginEntries {...entries} checks={checks} origins={matching} />
            <OriginCount shown={matching.length} total={origins.length} />
        </>
    );
}
