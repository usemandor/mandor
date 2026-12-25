import { useMessages } from '@mandor/i18n';
import { IconButton, SearchInput } from '@mandor/ui';

import { SheetBar } from '../../../sheet/components/list/SheetBar.js';
import type { Asking, ImportSource } from '../../hooks/useImportAdd.js';

/** The two ways to add more, with the glyph and the name of each. */
const PICKS = [
    { from: 'files', icon: 'add-file', label: 'addFiles' },
    { from: 'folder', icon: 'add-folder', label: 'addFolder' },
] as const;

type DocumentBarProps = {
    asking: readonly Asking[];
    filter: string;
    onAdd: (from: ImportSource) => void;
    onFilter: (filter: string) => void;
};

/** The band over the list: what narrows it, and the two ways to add more to it. */
export function DocumentBar({ asking, filter, onAdd, onFilter }: DocumentBarProps) {
    const messages = useMessages('import');

    return (
        <SheetBar>
            <SearchInput
                className="h-control flex-1"
                label={messages('filter')}
                onValueChange={onFilter}
                placeholder={messages('filter')}
                value={filter}
            />
            {PICKS.map(({ from, icon, label }) => {
                const busy = asking.includes(from);

                return (
                    <IconButton
                        data-spin={busy ? '' : undefined}
                        icon={busy ? 'loading' : icon}
                        key={from}
                        label={messages(label)}
                        onClick={() => {
                            onAdd(from);
                        }}
                        size="md"
                    />
                );
            })}
        </SheetBar>
    );
}
