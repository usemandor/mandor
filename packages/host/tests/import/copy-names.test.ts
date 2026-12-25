import { describe, expect, it } from 'vitest';

import { createCopyNames } from '../../src/import/copy-names.js';

describe('the names of the copies', () => {
    it('takes the first free one, in the language of the window, and keeps it', () => {
        const taken = new Set(['Api (copy)']);
        const name = createCopyNames(taken, 'en');

        expect(name('Api')).toBe('Api (copy 2)');
        expect(name('Api')).toBe('Api (copy 2)');
        expect(createCopyNames(taken, 'es')('Api')).toBe('Api (copia)');
        expect(createCopyNames(taken, 'en')('Api')).toBe('Api (copy 3)');
    });
});
