import type { ErrorCode, ExportProgress } from '@mandor/ipc';
import { createStore } from 'zustand/vanilla';

import { nextStart } from '../card/lib/next-start.js';

/** Where the export of the card stands. */
export type RunStage = 'failed' | 'finished' | 'stopped' | 'working';

export type ExportRun = {
    documents: ExportProgress['documents'];
    /** Why it was not written, once it failed. */
    failure: ErrorCode | null;
    /** When it started, against the other cards of the corner. */
    since: number;
    stage: RunStage;
    /** The name of what is being exported. */
    name: string;
};

type ExportRunState = {
    /** The card was put away; the status line brings it back. */
    hidden: boolean;
    /** What the card follows; null is no card. */
    run: ExportRun | null;
};

type ExportRunActions = {
    begin: (name: string, documents: ExportProgress['documents']) => void;
    /** What failed is written again, in the card it already has. */
    again: () => void;
    told: (documents: ExportProgress['documents']) => void;
    ended: (stage: RunStage, failure?: ErrorCode) => void;
    clear: () => void;
    flip: () => void;
};

type Documents = ExportProgress['documents'];

function asTold(documents: Documents): Documents {
    return documents;
}

/** The last push of a write may never be told: one that finished has every document in. */
function allIn(documents: Documents): Documents {
    return documents.map((document) => ({ ...document, state: 'done' }));
}

/** Nothing is in: the write starts over, or it was stopped and what it had written is gone. */
function allWaiting(documents: Documents): Documents {
    return documents.map((document) => ({ ...document, state: 'waiting' }));
}

const AT_END: Readonly<Record<RunStage, (documents: Documents) => Documents>> = {
    failed: asTold,
    finished: allIn,
    stopped: allWaiting,
    working: asTold,
};

// store-scope: window — the export goes on whatever origin or workspace is on screen.
export const exportRunStore = createStore<ExportRunActions & ExportRunState>()((set) => ({
    hidden: false,
    run: null,
    begin: (name, documents) => {
        const since = nextStart();

        set({
            hidden: false,
            run: { documents, failure: null, name, since, stage: 'working' },
        });
    },
    again: () => {
        set(({ run }) =>
            run === null
                ? {}
                : {
                      run: {
                          ...run,
                          documents: allWaiting(run.documents),
                          failure: null,
                          stage: 'working',
                      },
                  },
        );
    },
    told: (documents) => {
        set(({ run }) => (run === null ? {} : { run: { ...run, documents } }));
    },
    ended: (stage, failure) => {
        set(({ run }) =>
            run === null
                ? {}
                : {
                      run: {
                          ...run,
                          documents: AT_END[stage](run.documents),
                          failure: failure ?? null,
                          stage,
                      },
                  },
        );
    },
    clear: () => {
        set({ run: null });
    },
    flip: () => {
        set((state) => ({ hidden: !state.hidden }));
    },
}));
