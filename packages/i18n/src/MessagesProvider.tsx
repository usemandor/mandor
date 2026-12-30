import { I18nextProvider } from 'react-i18next';
import { useMemo, type PropsWithChildren } from 'react';

import { createI18n } from './create-i18n.js';
import { DEFAULT_LANGUAGE } from './generated/resources.js';
import { useHeldLanguage } from './hooks/useHeldLanguage.js';
import type { MessagePreferences } from './message-preferences.js';
import { spokenLanguageOf } from './spoken-language.js';

type MessagesProviderProps = PropsWithChildren<{
    preferences: MessagePreferences;
}>;

/** Makes compiled messages follow the current preference, defaulting to English. */
export function MessagesProvider({ children, preferences }: MessagesProviderProps) {
    const language = useHeldLanguage(spokenLanguageOf(preferences.language ?? DEFAULT_LANGUAGE));
    const i18n = useMemo(() => (language === null ? null : createI18n(language)), [language]);

    if (i18n === null) {
        return null;
    }

    return <I18nextProvider i18n={i18n}>{children}</I18nextProvider>;
}
