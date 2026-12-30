import { afterEach, describe, expect, it, vi } from 'vitest';

import { resolveWindowPreferences } from '../src/window-preferences.js';

function systemSpeaks(...tags: string[]) {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(tags);
}

afterEach(() => {
    vi.restoreAllMocks();
});

describe('what the window reads its preferences as', () => {
    it('speaks the language of the system until one is chosen', () => {
        systemSpeaks('es-PE', 'en-US');

        expect(resolveWindowPreferences({})['appearance.language']).toBe('es');
    });

    it('keeps the language the person chose, whatever the system speaks', () => {
        systemSpeaks('es-PE');

        const values = resolveWindowPreferences({ 'appearance.language': 'en' });

        expect(values['appearance.language']).toBe('en');
    });

    it('speaks English when the app does not speak what the system asks for', () => {
        systemSpeaks('ca-ES');

        expect(resolveWindowPreferences({})['appearance.language']).toBe('en');
    });
});
