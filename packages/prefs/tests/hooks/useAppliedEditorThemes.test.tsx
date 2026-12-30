import { EDITOR_THEME_PREFERENCES, resolvePreferenceValues } from '@mandor/schema';
import { DEFAULT_EDITOR_THEMES, EDITOR_THEMES, editorThemeOf } from '@mandor/ui';
import { cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { useAppliedEditorThemes } from '../../src/hooks/useAppliedEditorThemes.js';

function codeText(): string {
    return document.documentElement.style.getPropertyValue('--code-keyword');
}

afterEach(() => {
    cleanup();
    document.documentElement.removeAttribute('data-theme');
});

describe('the editor themes the window wears', () => {
    it('are offered by the settings exactly as the editor has them', () => {
        const [light, dark] = EDITOR_THEME_PREFERENCES;

        expect(light.values).toEqual(EDITOR_THEMES.light.map((theme) => theme.id));
        expect(dark.values).toEqual(EDITOR_THEMES.dark.map((theme) => theme.id));
        expect([light.defaultValue, dark.defaultValue]).toEqual([
            DEFAULT_EDITOR_THEMES.light,
            DEFAULT_EDITOR_THEMES.dark,
        ]);
    });

    it('follow the choice and go back to the default as the window leaves', () => {
        document.documentElement.dataset['theme'] = 'dark';

        const values = resolvePreferenceValues({
            app: { 'appearance.editorThemeDark': 'dracula' },
        });
        const { unmount } = renderHook(() => {
            useAppliedEditorThemes(values);
        });

        expect(codeText()).toBe(editorThemeOf('dark', 'dracula').keyword);

        unmount();

        expect(codeText()).toBe('');
    });
});
