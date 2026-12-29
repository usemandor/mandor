import type { EditorRole } from '../themes/editor-themes.js';

/** A token of a grammar, the role it takes from the theme of the editor, and its type style. */
export type ThemeRule = readonly [token: string, role: EditorRole | null, fontStyle?: string];
