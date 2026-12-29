import { createI18n, releaseOtherMessages } from '@mandor/i18n';
import { describe, expect, it } from 'vitest';

import { loadFirstMessages } from '../src/load-first-messages.js';
import { writeAppPreferences } from '../src/preferences-storage.js';

describe('the language of the first frame', () => {
    it('is loaded before anything draws, the one the person chose', async () => {
        releaseOtherMessages('en');
        writeAppPreferences({ 'appearance.language': 'es' });

        await loadFirstMessages();

        expect(createI18n('es').t('menu:copy')).toBe('Copiar');
    });
});
