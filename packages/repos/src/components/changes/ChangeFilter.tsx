import { useMessages } from '@mandor/i18n';
import { SearchInput, Select } from '@mandor/ui';
import { useStore } from 'zustand';

import { changesPageStore } from '../../lib/changes-page-store.js';

/** What narrows the history: what is typed, and which changes. */
export function ChangeFilter() {
    const messages = useMessages('changes');
    const query = useStore(changesPageStore, (state) => state.query);
    const show = useStore(changesPageStore, (state) => state.show);

    return (
        <div
            className="flex shrink-0 items-center gap-gap-control p-pad-panel"
            data-part="change-filter"
        >
            <SearchInput
                className="min-w-0 flex-1"
                label={messages('filter')}
                onValueChange={changesPageStore.getState().setQuery}
                placeholder={messages('filter')}
                value={query}
            />
            <Select
                className="h-control shrink-0"
                fitChosen
                label={messages('showLabel')}
                onValueChange={changesPageStore.getState().setShow}
                options={[
                    { label: messages('show.all'), value: 'all' },
                    { label: messages('show.deleted'), value: 'deleted' },
                    { label: messages('show.mine'), value: 'mine' },
                ]}
                value={show}
            />
        </div>
    );
}
