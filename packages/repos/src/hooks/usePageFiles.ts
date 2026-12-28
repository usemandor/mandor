import type { ConflictSummary } from '@mandor/ipc';
import { useShellStore } from '@mandor/shell';
import { useMemo } from 'react';
import { useStore } from 'zustand';

import { conflictsPageStore } from '../lib/conflicts-page-store.js';

/** The files the page lists, which of them still wait and the one it is showing. */
export type PageFiles = {
    known: readonly ConflictSummary[];
    waiting: ReadonlySet<string>;
    selected: ConflictSummary | undefined;
};

export function usePageFiles(): PageFiles {
    const known = useStore(conflictsPageStore, (state) => state.known);
    const sent = useStore(conflictsPageStore, (state) => state.sent);
    const open = useShellStore((state) => state.conflicts);
    const shown = useShellStore((state) => state.shownConflict);

    return useMemo(() => {
        const waiting = new Set(open.map((each) => each.id).filter((id) => !sent.includes(id)));
        const selected =
            known.find((each) => each.id === shown) ??
            known.find((each) => waiting.has(each.id)) ??
            known[0];

        return { known, waiting, selected };
    }, [known, sent, open, shown]);
}
