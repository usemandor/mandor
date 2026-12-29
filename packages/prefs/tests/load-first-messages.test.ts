import { createI18n, releaseOtherMessages } from '@mandor/i18n';
import { describe, expect, it, vi } from 'vitest';

import { loadFirstMessages } from '../src/load-first-messages.js';
import { writeAppPreferences } from '../src/preferences-storage.js';

describe('the language of the first frame', () => {
    it('is loaded before anything draws, the one the person chose', async () => {
        releaseOtherMessages('en');
        writeAppPreferences({ 'appearance.language': 'es' });

        await loadFirstMessages();

        expect(createI18n('es').t('menu:copy')).toBe('Copiar');
    });

    it('is the one of the system for whoever has chosen none', async () => {
        releaseOtherMessages('en');
        const system = vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['es-PE']);

        await loadFirstMessages();
        system.mockRestore();

        expect(createI18n('es').t('menu:copy')).toBe('Copiar');
    });
});
