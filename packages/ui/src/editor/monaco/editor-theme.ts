import type { editor } from 'monaco-editor/editor/editor.api.js';

import type { EditorPalette } from '../themes/editor-themes.js';
import type { WindowTheme } from '../window-theme.js';
import { CODE_RULES } from './code-rules.js';
import { MARKDOWN_RULES } from './markdown-rules.js';
import type { ThemeRule } from './theme-rule.js';

/** The theme Monaco ships for each theme of the window, which the letters of a theme sit on. */
const BASE: Record<WindowTheme, editor.BuiltinTheme> = {
    dark: 'vs-dark',
    'dark-contrast': 'hc-black',
    light: 'vs',
    'light-contrast': 'hc-light',
};

const RULES: readonly ThemeRule[] = [...CODE_RULES, ...MARKDOWN_RULES];

function ruleOf(
    palette: EditorPalette,
    [token, role, fontStyle]: ThemeRule,
): editor.ITokenThemeRule {
    return {
        token,
        ...(role === null ? {} : { foreground: palette[role] }),
        ...(fontStyle === undefined ? {} : { fontStyle }),
    };
}

function bracketColors(palette: EditorPalette): editor.IColors {
    return Object.fromEntries(
        palette.brackets.map((color, depth) => [
            `editorBracketHighlight.foreground${String(depth + 1)}`,
            color,
        ]),
    );
}

/**
 * The theme Monaco is handed for one theme of the window: the one it ships, with the letters of
 * the chosen theme on it. The background, which the sheet leaves to the panel, and the chrome stay
 * as they are.
 */
export function editorTheme(
    theme: WindowTheme,
    palette: EditorPalette,
): editor.IStandaloneThemeData {
    return {
        base: BASE[theme],
        colors: { ...bracketColors(palette), 'editor.foreground': palette.text },
        inherit: true,
        rules: RULES.map((rule) => ruleOf(palette, rule)),
    };
}
