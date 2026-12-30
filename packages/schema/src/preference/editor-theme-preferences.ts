import type { PreferenceDefinition } from './preference-definition.js';

/**
 * The themes of the code editor, by the id their colours go by, in the order they are offered:
 * each tone of the window has its own, and the one the editors have from the start reads as the
 * default, which is why it is not among the names.
 */
const LIGHT_NAMES = {
    'github-light-default': 'GitHub Light',
    'one-light': 'One Light',
    'catppuccin-latte': 'Catppuccin Latte',
    'solarized-light': 'Solarized Light',
    'gruvbox-light-medium': 'Gruvbox Light',
    'night-owl-light': 'Light Owl',
};

const DARK_NAMES = {
    'github-dark-default': 'GitHub Dark',
    'one-dark-pro': 'One Dark Pro',
    dracula: 'Dracula',
    darcula: 'Darcula (JetBrains)',
    'material-theme-palenight': 'Material Palenight',
    'ayu-dark': 'Ayu Dark',
    'night-owl': 'Night Owl',
    'tokyo-night': 'Tokyo Night',
    monokai: 'Monokai',
    'synthwave-84': 'SynthWave ’84',
    'catppuccin-mocha': 'Catppuccin Mocha',
    nord: 'Nord',
    'gruvbox-dark-medium': 'Gruvbox Dark',
    'solarized-dark': 'Solarized Dark',
    'rose-pine': 'Rosé Pine',
    'everforest-dark': 'Everforest Dark',
};

export const EDITOR_THEME_PREFERENCES = [
    {
        defaultValue: 'light-plus',
        helpKey: 'preferences:editorThemeHelp',
        key: 'appearance.editorThemeLight',
        labelKey: 'preferences:editorTheme',
        optionNames: LIGHT_NAMES,
        scope: 'app',
        section: 'themes',
        type: 'select',
        values: ['light-plus', ...Object.keys(LIGHT_NAMES)],
    },
    {
        defaultValue: 'dark-plus',
        helpKey: 'preferences:editorThemeHelp',
        key: 'appearance.editorThemeDark',
        labelKey: 'preferences:editorTheme',
        optionNames: DARK_NAMES,
        scope: 'app',
        section: 'themes',
        type: 'select',
        values: ['dark-plus', ...Object.keys(DARK_NAMES)],
    },
] as const satisfies readonly PreferenceDefinition[];
