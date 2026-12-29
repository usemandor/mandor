import { afterEach, describe, expect, it } from 'vitest';

import {
    DEFAULT_EDITOR_THEMES,
    setEditorThemes,
} from '../../../src/editor/themes/editor-theme-choice.js';
import { editorThemeOf } from '../../../src/editor/themes/editor-themes.js';
import { followCodeColors } from '../../../src/editor/themes/follow-code-colors.js';

function worn(role: string): string {
    return document.documentElement.style.getPropertyValue(`--code-${role}`);
}

afterEach(() => {
    setEditorThemes(DEFAULT_EDITOR_THEMES);
    delete document.documentElement.dataset['theme'];
});

describe('the colours handed to the style sheets', () => {
    it('are the ones the editors wear, until they are taken off', () => {
        document.documentElement.dataset['theme'] = 'dark';

        const stop = followCodeColors();

        expect(worn('string')).toBe(editorThemeOf('dark', 'dark-plus').string);

        setEditorThemes({ ...DEFAULT_EDITOR_THEMES, dark: 'dracula' });

        expect(worn('string')).toBe(editorThemeOf('dark', 'dracula').string);

        stop();

        expect(worn('string')).toBe('');
    });
});
