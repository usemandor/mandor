import { describe, expect, it } from 'vitest';

import {
    PREFERENCE_DEFINITIONS,
    resolvePreferenceValues,
    type PreferenceValues,
} from '../../src/index.js';
import { EDITOR_PREFERENCES } from '../../src/preference/editor-preferences.js';
import { INTERFACE_PREFERENCES } from '../../src/preference/interface-preferences.js';
import { LIMIT_PREFERENCES } from '../../src/preference/limit-preferences.js';
import { RETENTION_PREFERENCES } from '../../src/preference/retention-preferences.js';
import { SCRIPT_PREFERENCES } from '../../src/preference/script-preferences.js';
import { THEME_IDS } from '../../src/preference/theme-id.js';
import { EDITOR_THEME_PREFERENCES } from '../../src/preference/editor-theme-preferences.js';

/** The defaults of the groups that each have a test of their own, as resolving leaves them. */
const GROUP_DEFAULTS = {
    'appearance.fontFamily': '',
    ...Object.fromEntries(
        [
            ...INTERFACE_PREFERENCES,
            ...EDITOR_PREFERENCES,
            ...RETENTION_PREFERENCES,
            ...LIMIT_PREFERENCES,
            ...SCRIPT_PREFERENCES,
        ].map((definition) => [definition.key, definition.defaultValue]),
    ),
};

describe('the preference schema', () => {
    it('declares only sections backed by existing preferences', () => {
        expect(PREFERENCE_DEFINITIONS).toEqual([
            {
                defaultValue: 'en',
                helpKey: 'preferences:languageHelp',
                key: 'appearance.language',
                labelKey: 'preferences:language',
                optionNames: {
                    en: 'English',
                    es: 'Español',
                    zh: '简体中文',
                    hi: 'हिन्दी',
                    pt: 'Português (Brasil)',
                    fr: 'Français',
                    de: 'Deutsch',
                    ja: '日本語',
                    ru: 'Русский',
                    ko: '한국어',
                },
                scope: 'app',
                section: 'interface',
                type: 'select',
                values: ['en', 'es', 'zh', 'hi', 'pt', 'fr', 'de', 'ja', 'ru', 'ko'],
            },
            {
                defaultValue: '',
                fixedFirst: false,
                helpKey: 'preferences:appFontFamilyHelp',
                key: 'appearance.fontFamily',
                labelKey: 'preferences:appFontFamily',
                maxLength: 200,
                scope: 'app',
                section: 'interface',
                type: 'font',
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
                values: ['light', 'light-contrast', 'dark', 'dark-contrast'],
            },
            {
                defaultValue: 'dark',
                helpKey: 'preferences:themeNightHelp',
                key: 'appearance.themeNight',
                labelKey: 'preferences:themeNight',
                scope: 'app',
                section: 'themes',
                type: 'select',
                values: ['light', 'light-contrast', 'dark', 'dark-contrast'],
            },
            {
                defaultValue: 'light',
                helpKey: 'preferences:themeManualHelp',
                key: 'appearance.themeManual',
                labelKey: 'preferences:themeManual',
                scope: 'app',
                section: 'themes',
                type: 'select',
                values: ['light', 'light-contrast', 'dark', 'dark-contrast'],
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
        ]);
    });

    it('prefers workspace values over repo and app values', () => {
        const app: PreferenceValues = {
            'appearance.language': 'en',
            'appearance.themeManual': 'light',
        };
        const repo: PreferenceValues = {
            'appearance.language': 'es',
            'appearance.themeManual': 'dark',
        };
        const workspace: PreferenceValues = { 'appearance.language': 'en' };

        expect(resolvePreferenceValues({ app, repo, workspace })).toEqual({
            'appearance.language': 'en',
            'appearance.themeMode': 'system',
            'appearance.themeDay': 'light',
            'appearance.themeNight': 'dark',
            'appearance.themeManual': 'dark',
            'appearance.editorThemeLight': 'light-plus',
            'appearance.editorThemeDark': 'dark-plus',
            'appearance.density': 'comfortable',
            'appearance.motion': 'system',
            'updates.mode': 'auto',
            'updates.channel': 'stable',
            ...GROUP_DEFAULTS,
        });
    });

    it('uses defaults when persisted values are invalid', () => {
        expect(
            resolvePreferenceValues({
                app: { 'appearance.language': 42, 'appearance.themeMode': 'high-contrast' },
            }),
        ).toEqual({
            'appearance.language': 'en',
            'appearance.themeMode': 'system',
            'appearance.themeDay': 'light',
            'appearance.themeNight': 'dark',
            'appearance.themeManual': 'light',
            'appearance.editorThemeLight': 'light-plus',
            'appearance.editorThemeDark': 'dark-plus',
            'appearance.density': 'comfortable',
            'appearance.motion': 'system',
            'updates.mode': 'auto',
            'updates.channel': 'stable',
            ...GROUP_DEFAULTS,
        });
    });

    it('names the four themes the three choices of a theme draw from', () => {
        expect(THEME_IDS).toEqual(['light', 'light-contrast', 'dark', 'dark-contrast']);
    });
});

describe('the themes of the code editor', () => {
    it('are a setting of the app, so they never travel with a workspace', () => {
        expect(EDITOR_THEME_PREFERENCES.map(({ scope }) => scope)).toEqual(['app', 'app']);
    });

    /** A name is its own in every language, and only the default is called by a message. */
    it('name every theme but the default of each tone', () => {
        for (const { defaultValue, optionNames, values } of EDITOR_THEME_PREFERENCES) {
            expect(values).toEqual([defaultValue, ...Object.keys(optionNames)]);
        }
    });
});
