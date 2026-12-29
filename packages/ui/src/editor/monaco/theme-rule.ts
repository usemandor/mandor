import type { GithubRole } from './github-palette.js';

/** What one token of a grammar wears; with no role it keeps the colour of the text. */
export type ThemeRule = readonly [token: string, role: GithubRole | null, fontStyle?: string];
