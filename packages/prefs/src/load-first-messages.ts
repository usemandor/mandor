import { loadMessages, spokenLanguageOf } from '@mandor/i18n';

import { readAppPreferences } from './preferences-storage.js';
import { resolveWindowPreferences } from './window-preferences.js';

/**
 * Loads the language of the first frame of a window, which waits for it: nothing is ever drawn in
 * another language first.
 */
export async function loadFirstMessages(): Promise<void> {
    const values = resolveWindowPreferences(readAppPreferences());

    await loadMessages(spokenLanguageOf(values['appearance.language']));
}
