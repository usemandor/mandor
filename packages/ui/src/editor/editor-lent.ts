/** What a button of a lent reference is called, in the caller's words. */
export type EditorLentLabels = {
    hide: (name: string) => string;
    more: (count: number) => string;
    show: (name: string) => string;
};

import type { EditorReference } from './editor-reference.js';

/**
 * The text of what a document names, shown inside it and never part of it. The editor knows
 * nothing of what the names stand for: it asks by name and shows what it is given.
 */
export type EditorLent = {
    /** The calls of a document, read every time: those with a warning lend nothing. */
    callsOf: (text: string) => readonly EditorReference[];
    labels: EditorLentLabels;
    /** A name inside a lent text was pressed. */
    onOpen: (name: string, aside: boolean) => void;
    /** The text kept under a name, read every time it is shown; nothing for a name without one. */
    textOf: (name: string) => string | undefined;
    /** Says when a text changed, and hands back the way to stop listening. */
    watch: (changed: () => void) => () => void;
};
