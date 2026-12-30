import { describe, expect, it } from 'vitest';

import {
    CONTRAST_PALETTES,
    EDITOR_ROLES,
    EDITOR_THEMES,
    editorThemeOf,
    type EditorPalette,
} from '../../../src/editor/themes/editor-themes.js';

const HEX = /^#[\da-f]{6}$/;
const TONES = ['dark', 'light'] as const;

const PALETTES: readonly [name: string, palette: EditorPalette][] = [
    ...TONES.flatMap((tone) =>
        EDITOR_THEMES[tone].map((theme): [string, EditorPalette] => [theme.id, theme]),
    ),
    ...TONES.map((tone): [string, EditorPalette] => [`${tone} contrast`, CONTRAST_PALETTES[tone]]),
];

/** What Monaco draws the high-contrast themes on. */
const CONTRAST_GROUND = { dark: '#000000', light: '#ffffff' };

function luminance(color: string): number {
    const [red = 0, green = 0, blue = 0] = [1, 3, 5].map((at) => {
        const channel = Number.parseInt(color.slice(at, at + 2), 16) / 255;

        return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
    });

    return 0.2126 * red + 0.7152 * green + 0.0722 * blue + 0.05;
}

function contrast(one: string, other: string): number {
    const [dim = 1, bright = 1] = [luminance(one), luminance(other)].sort((a, b) => a - b);

    return bright / dim;
}

describe('the themes of the editor', () => {
    it('offers the default first, then the others in their order', () => {
        expect(EDITOR_THEMES.light.map((theme) => theme.id)).toEqual([
            'light-plus',
            'github-light-default',
            'one-light',
            'catppuccin-latte',
            'solarized-light',
            'gruvbox-light-medium',
            'night-owl-light',
        ]);
        expect(EDITOR_THEMES.dark.map((theme) => theme.id)).toEqual([
            'dark-plus',
            'github-dark-default',
            'one-dark-pro',
            'dracula',
            'darcula',
            'material-theme-palenight',
            'ayu-dark',
            'night-owl',
            'tokyo-night',
            'monokai',
            'synthwave-84',
            'catppuccin-mocha',
            'nord',
            'gruvbox-dark-medium',
            'solarized-dark',
            'rose-pine',
            'everforest-dark',
        ]);
    });

    it.each(PALETTES)('gives %s a colour for every role and six brackets', (_, palette) => {
        const wrong = EDITOR_ROLES.filter((role) => !HEX.test(palette[role]));

        expect(wrong).toEqual([]);
        expect(palette.brackets).toHaveLength(6);
        expect(palette.brackets.filter((color) => !HEX.test(color))).toEqual([]);
    });

    it('wears no theme twice', () => {
        const themes = [...EDITOR_THEMES.dark, ...EDITOR_THEMES.light];
        const colors = themes.map((theme) => EDITOR_ROLES.map((role) => theme[role]).join(' '));

        expect(new Set(themes.map((theme) => theme.id)).size).toBe(themes.length);
        expect(new Set(colors).size).toBe(themes.length);
    });

    it.each(TONES)('reads every %s contrast colour at AA', (tone) => {
        const palette = CONTRAST_PALETTES[tone];
        const faint = [...EDITOR_ROLES.map((role) => palette[role]), ...palette.brackets].filter(
            (color) => contrast(color, CONTRAST_GROUND[tone]) < 4.5,
        );

        expect(faint).toEqual([]);
    });

    it('falls back on the default for a theme the tone does not have', () => {
        expect(editorThemeOf('dark', 'monokai').id).toBe('monokai');
        expect(editorThemeOf('light', 'monokai').id).toBe('light-plus');
    });
});
