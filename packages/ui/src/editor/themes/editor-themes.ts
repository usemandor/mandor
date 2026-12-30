import table from './editor-themes.json';

/**
 * What a theme of the editor colours, role by role. It colours the letters and nothing else: the
 * ground, the line numbers, the selection and the caret are the window's.
 */
export const EDITOR_ROLES = [
    'text',
    'comment',
    /** A word that steers the flow: `if`, `return`. */
    'keyword',
    /** A word that declares: `const`, `class`, `=>`. */
    'storage',
    /** A keyword of a grammar that does not tell the two apart. */
    'word',
    'string',
    'number',
    /** A value the language names: `true`, `null`. */
    'const',
    /** A name that was declared constant. */
    'declared',
    'op',
    'fn',
    'key',
    /** The name of a variable or of a property. */
    'var',
    /** A variable its language writes apart, as a shell one. */
    'variable',
    'tag',
    'attribute',
    'type',
    'regexp',
    'escape',
    'heading',
    'quote',
    'list',
    'link',
    'raw',
] as const;

export type EditorRole = (typeof EDITOR_ROLES)[number];

/** The colours of one theme: a colour for each role, and the ones its brackets pair by. */
export type EditorPalette = Readonly<Record<EditorRole, string>> & {
    readonly brackets: readonly string[];
};

export type EditorThemeTone = 'dark' | 'light';

export type EditorTheme = EditorPalette & { readonly id: string };

/** The themes to choose from, per tone, in the order they are offered: the default first. */
export const EDITOR_THEMES: Readonly<Record<EditorThemeTone, readonly EditorTheme[]>> = table;

/** What the editors wear over high contrast, where there is nothing to choose. */
export const CONTRAST_PALETTES: Readonly<Record<EditorThemeTone, EditorPalette>> = table.contrast;

/** The theme of a tone that goes by `id`; the default one for an id the tone lacks. */
export function editorThemeOf(tone: EditorThemeTone, id: string): EditorTheme {
    const themes = EDITOR_THEMES[tone];
    const theme = themes.find((each) => each.id === id) ?? themes[0];

    if (theme === undefined) {
        throw new Error(`There is no ${tone} theme of the editor.`);
    }

    return theme;
}
