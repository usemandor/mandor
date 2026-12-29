import type { WindowTheme } from '../window-theme.js';

/** What a piece of code is, in the words GitHub colours it by. */
export type GithubRole =
    | 'comment'
    | 'constant'
    | 'entity'
    | 'escape'
    | 'keyword'
    | 'list'
    | 'quote'
    | 'string'
    | 'tag'
    | 'text'
    | 'variable';

type GithubPalette = {
    /** The colours of nested pairs of brackets, the outermost first. */
    brackets: readonly string[];
    roles: Readonly<Record<GithubRole, string>>;
};

/**
 * GitHub Dark, with the values of `@primer/primitives` 7.10.0: the syntax of GitHub, the brackets
 * of its theme for VS Code, and for what only markdown says (escape, list, quote) those of its
 * Colorblind variant (primer/github-vscode-theme 6.3.5, MIT).
 */
const DARK: GithubPalette = {
    brackets: ['79c0ff', '56d364', 'e3b341', 'ffa198', 'ff9bce', 'd2a8ff'],
    roles: {
        comment: '8b949e',
        constant: '79c0ff',
        entity: 'd2a8ff',
        escape: 'ec8e2c',
        keyword: 'ff7b72',
        list: 'fdac54',
        quote: 'a5d6ff',
        string: 'a5d6ff',
        tag: '7ee787',
        text: 'c9d1d9',
        variable: 'ffa657',
    },
};

/** GitHub Light, from the same sources. */
const LIGHT: GithubPalette = {
    brackets: ['0969da', '1a7f37', '9a6700', 'cf222e', 'bf3989', '8250df'],
    roles: {
        comment: '6e7781',
        constant: '0550ae',
        entity: '8250df',
        escape: 'b35900',
        keyword: 'cf222e',
        list: '8a4600',
        quote: '0550ae',
        string: '0a3069',
        tag: '116329',
        text: '24292f',
        variable: '953800',
    },
};

/**
 * The colours of GitHub for each theme of the window. A high-contrast theme wears the colours of
 * its scheme, which read on the black and the white that Monaco draws it on.
 */
export const GITHUB: Readonly<Record<WindowTheme, GithubPalette>> = {
    dark: DARK,
    'dark-contrast': DARK,
    light: LIGHT,
    'light-contrast': LIGHT,
};
