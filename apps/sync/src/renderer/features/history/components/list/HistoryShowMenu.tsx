import { useMessages } from '@mandor/i18n';
import { Menu, MenuContent, MenuFilter, MenuItem, MenuTrigger, PickerButton } from '@mandor/ui';
import { useState } from 'react';
import { useStore } from 'zustand';

import { historyStore } from '../../history-store.js';
import { EVERY_SEND, FAILED_SENDS } from '../../history.slice.js';
import { useHistoryNarrowing } from '../../hooks/useHistoryNarrowing.js';
import { sendsMatching } from '../../lib/history-filter.js';
import { selectHistoryFor } from '../../select-history-for.js';

/** Beyond this many requests, the list is narrowed by typing. */
const UNFILTERED = 10;

type HistoryShowMenuProps = {
    workspaceId: string;
};

/** Which sends the list shows: all, the ones that failed, or those of one request. */
export function HistoryShowMenu({ workspaceId }: HistoryShowMenuProps) {
    const labels = useMessages('history');
    const query = useStore(historyStore, (state) => selectHistoryFor(workspaceId)(state).query);
    const show = useStore(historyStore, (state) => selectHistoryFor(workspaceId)(state).show);
    const { choices, words } = useHistoryNarrowing(workspaceId);
    const [typed, setTyped] = useState('');
    const fixed = [
        { label: labels('showAll'), value: EVERY_SEND },
        { label: labels('showFailed'), value: FAILED_SENDS },
    ];
    const chosen = [...fixed, ...choices].find((choice) => choice.value === show);
    const shown = choices.filter((choice) =>
        choice.label.toLowerCase().includes(typed.toLowerCase()),
    );

    function choose(value: string): void {
        const narrowing = { query, show: value };

        historyStore
            .getState()
            .setNarrowing(workspaceId, narrowing, sendsMatching(narrowing, words));
        setTyped('');
    }

    return (
        <Menu checkable>
            <MenuTrigger>
                <PickerButton
                    aria-label={labels('showNamed', { choice: chosen?.label ?? '' })}
                    className="h-control max-w-36 shrink-0"
                >
                    <span className="truncate">{chosen?.label}</span>
                </PickerButton>
            </MenuTrigger>
            <MenuContent fitTrigger="end">
                <HistoryRequestFilter
                    count={choices.length}
                    onValueChange={setTyped}
                    value={typed}
                />
                {[...fixed, ...shown].map((choice) => (
                    <MenuItem
                        checked={choice.value === show}
                        key={choice.value}
                        onSelect={() => {
                            choose(choice.value);
                        }}
                    >
                        {choice.label}
                    </MenuItem>
                ))}
            </MenuContent>
        </Menu>
    );
}

type HistoryRequestFilterProps = {
    count: number;
    onValueChange: (value: string) => void;
    value: string;
};

function HistoryRequestFilter({ count, onValueChange, value }: HistoryRequestFilterProps) {
    const labels = useMessages('history');

    if (count <= UNFILTERED) {
        return null;
    }

    return (
        <MenuFilter label={labels('filterRequests')} onValueChange={onValueChange} value={value} />
    );
}
