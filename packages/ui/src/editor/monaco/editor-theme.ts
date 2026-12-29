import type { editor } from 'monaco-editor/editor/editor.api.js';

import type { WindowTheme } from '../window-theme.js';
import { CODE_RULES } from './code-rules.js';
import { GITHUB } from './github-palette.js';
import { MARKDOWN_RULES } from './markdown-rules.js';
import type { ThemeRule } from './theme-rule.js';

/** The theme Monaco ships for each theme of the window, which the colours of GitHub sit on. */
const BASE: Record<WindowTheme, editor.BuiltinTheme> = {
    dark: 'vs-dark',
    'dark-contrast': 'hc-black',
    light: 'vs',
    'light-contrast': 'hc-light',
};

const RULES: readonly ThemeRule[] = [...CODE_RULES, ...MARKDOWN_RULES];

function ruleOf(theme: WindowTheme, [token, role, fontStyle]: ThemeRule): editor.ITokenThemeRule {
    return {
        token,
        ...(role === null ? {} : { foreground: GITHUB[theme].roles[role] }),
        ...(fontStyle === undefined ? {} : { fontStyle }),
    };
}

function bracketColors(theme: WindowTheme): editor.IColors {
    return Object.fromEntries(
        GITHUB[theme].brackets.map((color, depth) => [
            `editorBracketHighlight.foreground${String(depth + 1)}`,
            `#${color}`,
        ]),
    );
}

/**
 * The theme of the editors for one theme of the window: the one Monaco ships, with the syntax of
 * GitHub Light and Dark on it. The background, the text and the chrome stay Monaco's own.
 */
export function editorTheme(theme: WindowTheme): editor.IStandaloneThemeData {
    return {
        base: BASE[theme],
        colors: bracketColors(theme),
        inherit: true,
        rules: RULES.map((rule) => ruleOf(theme, rule)),
    };
}
