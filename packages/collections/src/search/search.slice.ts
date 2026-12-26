import type { SearchHit } from './search-workspace.js';

/** What the search of the files left out of the hits it handed over. */
export type SearchLeftOut = {
    /** How many lines it listed before stopping; `null` when it read every file. */
    cutAt: number | null;
    /** How many files were too heavy to look into. */
    skipped: number;
};

export const NOTHING_LEFT_OUT: SearchLeftOut = { cutAt: null, skipped: 0 };

export type SearchSlice = SearchLeftOut & {
    /** The hits the body of the bar lists: memory matches first, content matches under them. */
    hits: SearchHit[];
};

export function initialSearchSlice(): SearchSlice {
    return { hits: [], ...NOTHING_LEFT_OUT };
}
