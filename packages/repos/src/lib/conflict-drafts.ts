import type { ConflictChoice, ConflictItem, ConflictResolveRequest } from '@mandor/ipc';
import { scopeToOrigin } from '@mandor/shell';
import { createStore, type StoreApi } from 'zustand/vanilla';

/** The answers of one tab, keyed by the id of each question. */
export type ConflictChoices = Readonly<Record<string, ConflictChoice>>;

/** One answer as the tab keeps it: with the stamp of the question it was given over. */
type ConflictAnswer = { choice: ConflictChoice; over: string };

export type ConflictAnswers = Readonly<Record<string, ConflictAnswer>>;

/** What a resolution says: the answers, and what each of them was given over. */
export type StandingAnswers = Pick<ConflictResolveRequest, 'choices' | 'seen'>;

type LeaveAnswer = (leave: boolean) => void;

type ConflictDrafts = {
    /** The answers each tab has so far, filed under the id of the tab. They live in the window only. */
    answers: Record<string, ConflictAnswers>;
    /** The tabs whose closing waits for a word, each with the way to give it. */
    closing: Record<string, LeaveAnswer>;
    /** Gives the leave an answer: true lets the tab go, false keeps it. */
    answerLeave: (tabId: string, leave: boolean) => void;
    /** Resolves once the person says whether the tab may go; at once when nothing would be lost. */
    askToLeave: (tabId: string) => Promise<boolean>;
    /** Writes one answer, replacing the one the question had. */
    choose: (tabId: string, itemId: string, choice: ConflictChoice, over: string) => void;
    /** Takes back the answer of one question, which goes back to waiting. */
    clear: (tabId: string, itemId: string) => void;
    /** Lets go of everything a tab had answered; a leave still waiting is told to stay. */
    discard: (tabId: string) => void;
    /** Whether the tab has anything answered that closing it would lose. */
    hasDraft: (tabId: string) => boolean;
};

export type ConflictDraftsApi = StoreApi<ConflictDrafts>;

/** Which side an answer took, or nothing when it was a text the person wrote or no answer yet. */
export function pickOf(choice: ConflictChoice | undefined): 'ours' | 'theirs' | null {
    return choice !== undefined && 'pick' in choice ? choice.pick : null;
}

/**
 * The answers that are still to the questions as they stand: one whose question was asked again
 * since, over another text, waits for a new answer.
 */
export function standingAnswers(
    answers: ConflictAnswers,
    items: readonly Pick<ConflictItem, 'id' | 'stamp'>[],
): StandingAnswers {
    const standing = items.flatMap(({ id, stamp }) => {
        const answer = answers[id];

        return answer?.over === stamp ? [{ answer, id }] : [];
    });

    return {
        choices: Object.fromEntries(standing.map(({ answer, id }) => [id, answer.choice])),
        seen: Object.fromEntries(standing.map(({ answer, id }) => [id, answer.over])),
    };
}

function without<Value>(
    record: Readonly<Record<string, Value>>,
    key: string,
): Record<string, Value> {
    return Object.fromEntries(Object.entries(record).filter(([each]) => each !== key));
}

export const conflictDrafts: ConflictDraftsApi = scopeToOrigin(
    createStore<ConflictDrafts>()((set, get) => ({
        answerLeave: (tabId, leave) => {
            const answer = get().closing[tabId];

            set((state) => ({ closing: without(state.closing, tabId) }));
            answer?.(leave);
        },
        askToLeave: (tabId) => {
            if (!get().hasDraft(tabId)) {
                return Promise.resolve(true);
            }

            return new Promise<boolean>((resolve) => {
                const earlier = get().closing[tabId];

                // A second ask while the first waits is the same question: both hear the one answer.
                set((state) => ({
                    closing: {
                        ...state.closing,
                        [tabId]: (leave) => {
                            earlier?.(leave);
                            resolve(leave);
                        },
                    },
                }));
            });
        },
        answers: {},
        choose: (tabId, itemId, choice, over) => {
            set((state) => ({
                answers: {
                    ...state.answers,
                    [tabId]: { ...state.answers[tabId], [itemId]: { choice, over } },
                },
            }));
        },
        clear: (tabId, itemId) => {
            set((state) => ({
                answers: { ...state.answers, [tabId]: without(state.answers[tabId] ?? {}, itemId) },
            }));
        },
        closing: {},
        discard: (tabId) => {
            get().closing[tabId]?.(false);
            set((state) => ({
                answers: without(state.answers, tabId),
                closing: without(state.closing, tabId),
            }));
        },
        hasDraft: (tabId) => Object.keys(get().answers[tabId] ?? {}).length > 0,
    })),
);
