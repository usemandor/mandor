import { useMessages } from '@mandor/i18n';
import { openSettings } from '@mandor/prefs';
import { IconButton, Menu, MenuContent, MenuItem, MenuTrigger } from '@mandor/ui';
import { useState } from 'react';
import { useStore } from 'zustand';

import { historyStore } from '../../history-store.js';
import { selectHistoryFor } from '../../select-history-for.js';
import { HistoryDeleteDialog } from '../dialog/HistoryDeleteDialog.js';

type HistoryMoreMenuProps = {
    workspaceId: string;
};

/** How much the history keeps, and emptying it, which asks first. */
export function HistoryMoreMenu({ workspaceId }: HistoryMoreMenuProps) {
    const labels = useMessages('history');
    const empty = useStore(
        historyStore,
        (state) => selectHistoryFor(workspaceId)(state).summaries.length === 0,
    );
    const [clearing, setClearing] = useState(false);

    return (
        <>
            <Menu>
                <MenuTrigger>
                    <IconButton icon="more-horizontal" label={labels('more')} />
                </MenuTrigger>
                <MenuContent fitTrigger="end">
                    <MenuItem
                        onSelect={() => {
                            openSettings('history');
                        }}
                    >
                        {labels('retention')}
                    </MenuItem>
                    <MenuItem
                        disabled={empty}
                        onSelect={() => {
                            setClearing(true);
                        }}
                    >
                        {labels('clear')}
                    </MenuItem>
                </MenuContent>
            </Menu>
            <HistoryDeleteDialog
                deleting={clearing ? 'all' : null}
                onClose={() => {
                    setClearing(false);
                }}
                workspaceId={workspaceId}
            />
        </>
    );
}
