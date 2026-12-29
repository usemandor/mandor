import { loadMessages, spokenLanguageOf } from '@mandor/i18n';
import { resolvePreferenceValues } from '@mandor/schema';

import { readAppPreferences } from './preferences-storage.js';

/**
 * Loads the language of the first frame of a window, which waits for it: nothing is ever drawn in
 * another language first.
 */
export async function loadFirstMessages(): Promise<void> {
    const values = resolvePreferenceValues({ app: readAppPreferences() });

    await loadMessages(spokenLanguageOf(values['appearance.language']));
}
