import type { ConflictDetail } from '@mandor/ipc';
import { useRowWindow, type RowWindow } from '@mandor/ui';
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { useStore } from 'zustand';

import type { ConflictFileScope } from '../lib/conflict-file-context.js';
import { conflictRows, firstClashAt } from '../lib/conflict-rows.js';
import { conflictsPageStore } from '../lib/conflicts-page-store.js';
import { sayClash } from '../lib/kind-words.js';
import type { FlatRow } from '../lib/flat-row.js';
import { standingPicks } from '../lib/standing-picks.js';
import { useKindWords } from './useKindWords.js';

/** The lines of a file shown above the first place to answer, to tell where it is. */
const LEAD = 2;

type ConflictLinesState = {
    rows: FlatRow[];
    view: RowWindow;
    scroller: RefObject<HTMLDivElement | null>;
    scope: ConflictFileScope;
    open: (fold: string) => void;
    /** Keeps the row in focus drawn when it scrolls out of sight. */
    keep: (index: number) => void;
};

/** The rows of a drawn file: which stretches are open, where it starts and where focus goes. */
export function useConflictLines(detail: ConflictDetail, waiting: boolean): ConflictLinesState {
    const resultView = useStore(conflictsPageStore, (state) => state.resultView);
    const picks = useStore(conflictsPageStore, (state) => state.picks[detail.id]);
    const [opened, setOpened] = useState<ReadonlySet<string>>(new Set<string>());
    const [kept, setKept] = useState(0);
    const scroller = useRef<HTMLDivElement>(null);
    const placed = useRef(false);
    const wanted = useRef<string | null>(null);
    const words = useKindWords();
    const rows = useMemo(
        () =>
            conflictRows(sayClash(detail, words), {
                picked: standingPicks(detail, picks).picks,
                resultView,
                resolved: !waiting,
                opened,
            }),
        [detail, picks, resultView, waiting, opened, words],
    );
    const view = useRowWindow({
        count: rows.length,
        keyOf: (index) => rows[index]?.key ?? index,
        scroller: () => scroller.current,
        kept: [kept],
    });

    useEffect(() => {
        const first = firstClashAt(rows);

        if (placed.current || first < 0) {
            return;
        }

        placed.current = true;
        view.scrollTo(Math.max(first - LEAD, 0));
    });

    useEffect(() => {
        const row = scroller.current?.querySelector(`[data-row="${wanted.current ?? ''}"]`);
        const control = row?.querySelector<HTMLElement>('button');

        if (control === undefined || control === null) {
            return;
        }

        wanted.current = null;
        control.focus({ preventScroll: true });
    });

    return {
        rows,
        view,
        scroller,
        scope: {
            id: detail.id,
            theirs: detail.theirs?.author ?? '',
            focusRow: (key) => {
                wanted.current = key;
            },
        },
        open: (fold) => {
            setOpened((last) => new Set([...last, fold]));
        },
        keep: setKept,
    };
}
