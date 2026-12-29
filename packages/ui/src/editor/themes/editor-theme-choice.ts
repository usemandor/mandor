import { watchWindowTheme, windowTheme, type WindowTheme } from '../window-theme.js';
import {
    CONTRAST_PALETTES,
    editorThemeOf,
    type EditorPalette,
    type EditorThemeTone,
} from './editor-themes.js';

/** The theme the person wants the editors in, for each tone of the window. */
export type EditorThemeChoice = Readonly<Record<EditorThemeTone, string>>;

/** What the editors wear until the settings say otherwise. */
export const DEFAULT_EDITOR_THEMES: EditorThemeChoice = { dark: 'dark-plus', light: 'light-plus' };

const PALETTES: Record<WindowTheme, (choice: EditorThemeChoice) => EditorPalette> = {
    dark: (choice) => editorThemeOf('dark', choice.dark),
    'dark-contrast': () => CONTRAST_PALETTES.dark,
    light: (choice) => editorThemeOf('light', choice.light),
    'light-contrast': () => CONTRAST_PALETTES.light,
};

const state = { choice: DEFAULT_EDITOR_THEMES };

const listeners = new Set<() => void>();

/** Dresses every editor of the window in the chosen themes, the open ones included. */
export function setEditorThemes(choice: EditorThemeChoice): void {
    state.choice = choice;
    listeners.forEach((listener) => {
        listener();
    });
}

/** The colours the editors wear now: of the chosen theme, for the theme of the window. */
export function editorPalette(): EditorPalette {
    return PALETTES[windowTheme()](state.choice);
}

/**
 * Tells the colours each time they change, by another choice or another theme of the window, and
 * hands back the way to stop listening.
 */
export function watchEditorPalette(listener: (palette: EditorPalette) => void): () => void {
    let worn = editorPalette();
    const check = (): void => {
        const palette = editorPalette();

        if (palette === worn) {
            return;
        }

        worn = palette;
        listener(palette);
    };

    const unwatch = watchWindowTheme(check);

    listeners.add(check);

    return () => {
        listeners.delete(check);
        unwatch();
    };
}
