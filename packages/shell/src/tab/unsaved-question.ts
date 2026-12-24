import type { Translator } from '@mandor/i18n';
import type { ErrorCode } from '@mandor/ipc';
import { createStore, type StoreApi } from 'zustand/vanilla';

import { scopeToOrigin } from '../origin/origin-scope.js';
import { tabPreferences } from './tab-preferences.js';

/**
 * What a save answers: nothing once the work is on disk, the code of the refusal, or `kept` when
 * the person chose, while saving, to keep the tab after all — a save that first asks where.
 */
export type TabSaveOutcome = ErrorCode | 'kept' | null;

/** What the question about one piece of unsaved work says and how that work is put away. */
export type UnsavedAsk = {
    /** Puts the work on disk. Without it there is nowhere to: only letting it go is offered. */
    save?: (() => Promise<TabSaveOutcome>) | undefined;
    /** Read as the dialog is drawn, so it follows the language of the window. */
    words: (translate: Translator) => UnsavedWords;
};

/** The words of one question; `discard` replaces «don't save» where nothing could be saved. */
export type UnsavedWords = { body: string; discard?: string; title: string };

type UnsavedQuestion = {
    /** The question that waits for a word, with the way to give it; nothing while no one asks. */
    asking: { ask: UnsavedAsk; leave: (leave: boolean) => void } | null;
    /** Settles the question: true lets the work go —saved or let go of— and false keeps it. */
    answer: (leave: boolean) => void;
    /** Resolves once the person says whether unsaved work may go. */
    ask: (ask: UnsavedAsk) => Promise<boolean>;
};

export type UnsavedQuestionApi = StoreApi<UnsavedQuestion>;

/**
 * The one question the window asks before unsaved work leaves: save it, let it go, or keep it.
 * One at a time —closing many asks about each in turn— so the window holds one question, never a
 * queue: a question asked over another answers the older one with a no.
 */
export const unsavedQuestion: UnsavedQuestionApi = scopeToOrigin(
    createStore<UnsavedQuestion>()((set, get) => ({
        answer: (leave) => {
            const asking = get().asking;

            set({ asking: null });
            asking?.leave(leave);
        },
        ask: (ask) =>
            new Promise<boolean>((resolve) => {
                get().asking?.leave(false);
                set({ asking: { ask, leave: resolve } });
            }),
        asking: null,
    })),
);

/** Asks before unsaved work is let go, unless the person chose not to be asked. */
export function askBeforeLosing(ask: UnsavedAsk): Promise<boolean> {
    return tabPreferences.getState().askUnsaved
        ? unsavedQuestion.getState().ask(ask)
        : Promise.resolve(true);
}
