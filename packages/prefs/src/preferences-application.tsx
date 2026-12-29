import { MessagesProvider } from '@mandor/i18n';
import { textDirectionOf } from '@mandor/schema';
import { TextDirection } from '@mandor/ui';
import { useLayoutEffect, type PropsWithChildren } from 'react';

import { EditorRailPreferences } from './EditorRailPreferences.js';
import { useAppearanceInMain } from './hooks/useAppearanceInMain.js';
import { useAppliedCodePreferences } from './hooks/useAppliedCodePreferences.js';
import { useApplicationFont } from './hooks/useApplicationFont.js';
import { useAppliedEditorThemes } from './hooks/useAppliedEditorThemes.js';
import { useAppliedLimits } from './hooks/useAppliedLimits.js';
import { useAppliedTabPreferences } from './hooks/useAppliedTabPreferences.js';
import { useInstallChannel } from './hooks/useInstallChannel.js';
import { useKeptTextZoom } from './hooks/useKeptTextZoom.js';
import { useRootData } from './hooks/useRootData.js';
import { useScriptLimitsInMain } from './hooks/useScriptLimitsInMain.js';
import { useUpdatesInMain } from './hooks/useUpdatesInMain.js';
import { usePreferences } from './preferences-context.js';
import { useAppliedTheme } from './theme/useAppliedTheme.js';

type PreferencesApplicationProps = PropsWithChildren;

export function PreferencesApplication({ children }: PreferencesApplicationProps) {
    const { values, writePreference } = usePreferences();
    const language = values['appearance.language'];
    const direction = textDirectionOf(language);
    const { source, theme } = useAppliedTheme();

    useAppliedTabPreferences(values);
    useAppliedCodePreferences(values);
    useApplicationFont(values['appearance.fontFamily']);
    useKeptTextZoom(values['editor.wheelZoom'] === 'on');
    useAppliedEditorThemes(values);
    useAppliedLimits(values);
    useInstallChannel(writePreference);
    useScriptLimitsInMain(values);
    useUpdatesInMain(values);

    // The theme is always named, the system's included: the stylesheets keep following the system
    // only for the instant before the preferences load. The density moves every panel, and a
    // layer opened at once already has to move as chosen; following the system names no motion.
    useAppearanceInMain(source);
    useRootData('theme', theme);
    useRootData('density', values['appearance.density']);
    useRootData('motion', values['appearance.motion'], 'system');

    // What language the window is being read in, and which way it runs, said where anything can
    // read it: a screen reader pronounces the page by it, the editor picks its own messages off
    // it, and the stylesheets lay the window out from the side the text starts on. A layout
    // effect, because the effects of what the window holds run before the ones of the window, and
    // an editor restored open would load its messages before a plain effect said the language.
    useLayoutEffect(() => {
        const root = document.documentElement;

        root.lang = language;
        root.dir = direction;

        return () => {
            root.removeAttribute('lang');
            root.removeAttribute('dir');
        };
    }, [language, direction]);

    return (
        <MessagesProvider preferences={{ language }}>
            <TextDirection dir={direction}>
                <EditorRailPreferences>{children}</EditorRailPreferences>
            </TextDirection>
        </MessagesProvider>
    );
}
