import { afterEach, describe, expect, it, vi } from 'vitest';

import {
    DEFAULT_EDITOR_THEMES,
    editorPalette,
    setEditorThemes,
    watchEditorPalette,
} from '../../../src/editor/themes/editor-theme-choice.js';
import { CONTRAST_PALETTES, editorThemeOf } from '../../../src/editor/themes/editor-themes.js';

const CHOICE = { dark: 'dracula', light: 'one-light' };

function wear(theme: string): void {
    document.documentElement.dataset['theme'] = theme;
}

afterEach(() => {
    setEditorThemes(DEFAULT_EDITOR_THEMES);
    delete document.documentElement.dataset['theme'];
});

describe('the theme of the editors', () => {
    it('is the one chosen for the tone of the window', () => {
        setEditorThemes(CHOICE);
        wear('dark');

        expect(editorPalette()).toBe(editorThemeOf('dark', 'dracula'));

        wear('light');

        expect(editorPalette()).toBe(editorThemeOf('light', 'one-light'));
    });

    it('leaves the choice aside over high contrast', () => {
        setEditorThemes(CHOICE);
        wear('dark-contrast');

        expect(editorPalette()).toBe(CONTRAST_PALETTES.dark);

        wear('light-contrast');

        expect(editorPalette()).toBe(CONTRAST_PALETTES.light);
    });

    it('tells whoever listens only when the colours change, and stops when asked', async () => {
        const listener = vi.fn();

        wear('dark');

        const stop = watchEditorPalette(listener);

        setEditorThemes({ ...DEFAULT_EDITOR_THEMES, light: 'one-light' });

        expect(listener).not.toHaveBeenCalled();

        wear('light');
        await vi.waitFor(() => {
            expect(listener).toHaveBeenCalledWith(editorThemeOf('light', 'one-light'));
        });
        stop();
        setEditorThemes(DEFAULT_EDITOR_THEMES);

        expect(listener).toHaveBeenCalledOnce();
    });
});
