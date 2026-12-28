import type { ConflictDetail, ConflictSummary } from '@mandor/ipc';
import { bridge, fireAndForget } from '@mandor/shell';
import { useEffect, useState } from 'react';
import { useStore } from 'zustand';
import { useShallow } from 'zustand/react/shallow';

import { conflictsPageStore } from '../lib/conflicts-page-store.js';
import { readConflict } from '../lib/read-conflict.js';
import { standingPicks } from '../lib/standing-picks.js';

export type ConflictReading = {
    /** The file as last read; absent until the first answer. */
    detail: ConflictDetail | undefined;
    /** It waits for an answer and could not be read. */
    failed: boolean;
    retry: () => void;
};

/**
 * Keeps the file on screen read with what is picked in it: again with every pick, every change
 * main says and every retry. A file already answered is not read any more: its last reading is
 * what it goes on showing.
 */
export function useConflictRead(file: ConflictSummary, waiting: boolean): ConflictReading {
    const id = waiting ? file.id : undefined;
    const version = `${file.at}:${String(file.open)}`;
    const detail = useStore(conflictsPageStore, (state) => state.details[file.id]);
    const picks = useStore(
        conflictsPageStore,
        useShallow((state) => standingPicks(state.details[file.id], state.picks[file.id]).picks),
    );
    const [attempt, setAttempt] = useState(0);
    const [failedId, setFailedId] = useState<string | null>(null);

    useEffect(() => {
        if (id === undefined) {
            return undefined;
        }

        let alive = true;
        const read = (): void => {
            fireAndForget(
                readConflict(id, picks).then((heard) => {
                    if (alive) {
                        setFailedId(heard ? null : id);
                    }
                }),
            );
        };

        const stop = bridge.conflict.onChanged(read);

        read();

        return () => {
            alive = false;
            stop();
        };
    }, [id, picks, version, attempt]);

    return {
        detail,
        failed: id !== undefined && failedId === id,
        retry: () => {
            setFailedId(null);
            setAttempt((last) => last + 1);
        },
    };
}
