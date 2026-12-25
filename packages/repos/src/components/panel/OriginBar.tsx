import { useMessages } from '@mandor/i18n';
import { pageViewStore, setPageShape } from '@mandor/shell';
import { PageBar, PageFilter, PageViewSwitch, Select } from '@mandor/ui';
import { useStore } from 'zustand';

import type { OriginStateFilter } from '../../lib/origin-health.js';

type OriginBarProps = {
    query: string;
    onQueryChange: (query: string) => void;
    filter: OriginStateFilter;
    onFilterChange: (filter: OriginStateFilter) => void;
};

/** What narrows the origins, by what is typed and by their state, and the shape they are seen in. */
export function OriginBar({ query, onQueryChange, filter, onFilterChange }: OriginBarProps) {
    const messages = useMessages('origins');
    const shell = useMessages('shell');
    const shape = useStore(pageViewStore, (state) => state.shapes.origins);

    return (
        <PageBar>
            <PageFilter label={shell('pageFilter')} onValueChange={onQueryChange} value={query} />
            <Select
                className="h-control shrink-0"
                label={messages('filterState')}
                onValueChange={onFilterChange}
                options={[
                    { label: messages('filterAll'), value: 'all' },
                    { label: messages('filterUp'), value: 'up' },
                    { label: messages('filterDown'), value: 'down' },
                ]}
                value={filter}
            />
            <PageViewSwitch
                labels={{ list: shell('pageViewList'), grid: shell('pageViewGrid') }}
                onShapeChange={(next) => {
                    setPageShape('origins', next);
                }}
                shape={shape}
            />
        </PageBar>
    );
}
