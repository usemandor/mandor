import { afterEach, describe, expect, it } from 'vitest';

import { readSystemFamilies } from '../../src/lib/read-system-families.js';

afterEach(() => {
    delete window.queryLocalFonts;
});

describe('the families installed on the machine', () => {
    it('lists each family once, in the order a reader looks them up', async () => {
        window.queryLocalFonts = () =>
            Promise.resolve([{ family: 'Verdana' }, { family: 'arial' }, { family: 'Verdana' }]);

        await expect(readSystemFamilies()).resolves.toEqual(['arial', 'Verdana']);
    });

    it('has none where the window cannot ask', async () => {
        await expect(readSystemFamilies()).resolves.toEqual([]);
    });

    it('has none when the window is refused', async () => {
        window.queryLocalFonts = () => Promise.reject(new DOMException('denied', 'SecurityError'));

        await expect(readSystemFamilies()).resolves.toEqual([]);
    });
});
