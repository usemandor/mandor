import { useMessages } from '@mandor/i18n';
import { ChevronDownIcon } from '@mandor/icons';
import type { ImportWay } from '@mandor/interop-core';
import { Button, Menu, MenuContent, MenuItem, MenuTrigger } from '@mandor/ui';
import { useStore } from 'zustand';

import { importRowsStore } from '../../import-rows-store.js';

/** The ways in, in the order the menu offers them: the short words for the row, the long ones. */
const WAYS = {
    update: { short: 'way.update', long: 'wayLong.update' },
    replace: { short: 'way.replace', long: 'wayLong.replace' },
    copy: { short: 'way.copy', long: 'wayLong.copy' },
} as const satisfies Record<ImportWay, { short: string; long: string }>;

const ORDER = ['update', 'replace', 'copy'] as const satisfies readonly ImportWay[];

type WaySelectProps = {
    id: string;
};

/** How a document that is already there comes in: over what is there, or beside it. */
export function WaySelect({ id }: WaySelectProps) {
    const messages = useMessages('import');
    const row = useStore(importRowsStore, (state) => state.byId[id]);
    const way = useStore(importRowsStore, (state) => state.ways[id] ?? 'update');
    const setWay = useStore(importRowsStore, (state) => state.setWay);

    if (row === undefined || !row.here || row.state !== 'ready') {
        return null;
    }

    return (
        <Menu checkable>
            <MenuTrigger>
                <Button
                    aria-label={messages('wayChosen', {
                        name: row.name,
                        way: messages(WAYS[way].short),
                    })}
                    className="pe-1 text-xs text-text-secondary"
                    data-part="way-select"
                    onClick={(event) => {
                        event.stopPropagation();
                    }}
                    size="sm"
                    tabIndex={-1}
                    variant="ghost"
                >
                    {messages(WAYS[way].short)}
                    <ChevronDownIcon size="xs" />
                </Button>
            </MenuTrigger>
            <MenuContent fitTrigger="end">
                {ORDER.map((each) => (
                    <MenuItem
                        checked={each === way}
                        key={each}
                        onSelect={() => {
                            setWay(id, each);
                        }}
                    >
                        {messages(WAYS[each].long)}
                    </MenuItem>
                ))}
            </MenuContent>
        </Menu>
    );
}
