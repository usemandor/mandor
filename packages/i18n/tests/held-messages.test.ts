import { afterAll, describe, expect, it } from 'vitest';

import { createI18n } from '../src/create-i18n.js';
import { loadPlainI18n } from '../src/create-plain-i18n.js';
import {
    heldMessages,
    loadMessages,
    releaseOtherMessages,
    requireMessages,
} from '../src/held-messages.js';

describe('the messages a process holds', () => {
    // The files of a worker share their modules, and every test of the window reads English.
    afterAll(async () => {
        await Promise.all([loadMessages('en'), loadMessages('es')]);
    });

    it('holds a language only once it was asked for, and lets the others go', async () => {
        await loadMessages('es');
        releaseOtherMessages('es');

        expect(heldMessages('es')).toBeDefined();
        expect(heldMessages('en')).toBeUndefined();
    });

    it('reads a language anew after it was let go, so nothing else keeps it', async () => {
        await loadMessages('en');

        const before = heldMessages('en');

        await loadMessages('en');

        expect(heldMessages('en')).toBe(before);

        releaseOtherMessages('es');
        await loadMessages('en');

        expect(heldMessages('en')).not.toBe(before);
    });

    it('says so when a translator is asked for a language nobody loaded', () => {
        releaseOtherMessages('es');

        expect(() => requireMessages('en')).toThrow('the messages of "en" are not loaded');
        expect(() => createI18n('en')).toThrow('the messages of "en" are not loaded');
    });

    it('lends a language to a translator without holding it', async () => {
        releaseOtherMessages('es');

        const page = await loadPlainI18n('en');

        expect(page.t('shell:closeTab')).toBe('Close tab');
        expect(heldMessages('en')).toBeUndefined();
    });
});
