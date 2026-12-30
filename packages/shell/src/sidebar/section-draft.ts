import { createStore } from 'zustand/vanilla';

/** The heights of the sections a line is being dragged over, until it is let go. */
// store-scope: window — it lives as long as one drag.
export const sectionDraft = createStore<{ heights: Record<string, number> }>(() => ({
    heights: {},
}));
