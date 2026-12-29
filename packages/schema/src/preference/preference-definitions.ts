import { EDITOR_PREFERENCES } from './editor-preferences.js';
import { EDITOR_THEME_PREFERENCES } from './editor-theme-preferences.js';
import { INTERFACE_LANGUAGES } from './interface-languages.js';
import { INTERFACE_PREFERENCES } from './interface-preferences.js';
import { LIMIT_PREFERENCES } from './limit-preferences.js';
import type { PreferenceDefinition } from './preference-definition.js';
import { RETENTION_PREFERENCES } from './retention-preferences.js';
import { SCRIPT_PREFERENCES } from './script-preferences.js';
import { THEME_IDS } from './theme-id.js';

export const PREFERENCE_DEFINITIONS = [
    {
        defaultValue: 'en',
        helpKey: 'preferences:languageHelp',
        key: 'appearance.language',
        labelKey: 'preferences:language',
        optionNames: Object.fromEntries(INTERFACE_LANGUAGES.map(({ code, name }) => [code, name])),
        scope: 'app',
        section: 'interface',
        type: 'select',
        values: INTERFACE_LANGUAGES.map(({ code }) => code),
    },
    ...INTERFACE_PREFERENCES,
    ...EDITOR_PREFERENCES,
    {
        defaultValue: 'system',
        helpKey: 'preferences:themeModeHelp',
        key: 'appearance.themeMode',
        labelKey: 'preferences:themeMode',
        scope: 'app',
        section: 'themes',
        type: 'select',
        values: ['system', 'manual'],
    },
    {
        defaultValue: 'light',
        helpKey: 'preferences:themeDayHelp',
        key: 'appearance.themeDay',
        labelKey: 'preferences:themeDay',
        scope: 'app',
        section: 'themes',
        type: 'select',
        values: THEME_IDS,
    },
    {
        defaultValue: 'dark',
        helpKey: 'preferences:themeNightHelp',
        key: 'appearance.themeNight',
        labelKey: 'preferences:themeNight',
        scope: 'app',
        section: 'themes',
        type: 'select',
        values: THEME_IDS,
    },
    {
        defaultValue: 'light',
        helpKey: 'preferences:themeManualHelp',
        key: 'appearance.themeManual',
        labelKey: 'preferences:themeManual',
        scope: 'app',
        section: 'themes',
        type: 'select',
        values: THEME_IDS,
    },
    ...EDITOR_THEME_PREFERENCES,
    {
        defaultValue: 'comfortable',
        helpKey: 'preferences:densityHelp',
        key: 'appearance.density',
        labelKey: 'preferences:density',
        scope: 'app',
        section: 'themes',
        type: 'select',
        values: ['comfortable', 'compact'],
    },
    {
        defaultValue: 'system',
        helpKey: 'preferences:motionHelp',
        key: 'appearance.motion',
        labelKey: 'preferences:motion',
        scope: 'app',
        section: 'themes',
        type: 'select',
        values: ['system', 'full', 'reduced'],
    },
    {
        defaultValue: 'auto',
        helpKey: 'preferences:updatesModeHelp',
        key: 'updates.mode',
        labelKey: 'preferences:updatesMode',
        scope: 'app',
        section: 'updates',
        type: 'select',
        values: ['auto', 'notify', 'manual'],
    },
    {
        defaultValue: 'stable',
        helpKey: 'preferences:updatesChannelHelp',
        key: 'updates.channel',
        labelKey: 'preferences:updatesChannel',
        scope: 'app',
        section: 'updates',
        type: 'select',
        values: ['stable', 'beta'],
    },
    ...RETENTION_PREFERENCES,
    ...LIMIT_PREFERENCES,
    ...SCRIPT_PREFERENCES,
] as const satisfies readonly PreferenceDefinition[];
