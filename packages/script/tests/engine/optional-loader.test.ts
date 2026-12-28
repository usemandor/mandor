import { describe, expect, it } from 'vitest';

import { loadedGuestOf, loadOptionalGuest } from '../../src/engine/optional-loader.js';

const NAMES = [
    'mandor.crypto.hash("md5", "a")',
    'crypto.randomUUID()',
    'new TextEncoder()',
    'new TextDecoder()',
    'new URL("https://a.test")',
    'setTimeout(f)',
    'clearInterval(1)',
    'queueMicrotask(f)',
    'structuredClone(1)',
];

describe('loadOptionalGuest', () => {
    it('loads nothing for a script that names no piece of it', async () => {
        const source = 'console.log(mandor.request.url, "cryptography", new URLSearchParams());';

        await expect(loadOptionalGuest(source)).resolves.toBeUndefined();
        expect(loadedGuestOf(source)).toEqual({ guests: [], names: {}, signs: false });
    });

    it.each(NAMES)('loads what %s needs, and gives its pieces', async (source) => {
        const optional = await loadOptionalGuest(source);

        expect(optional?.optionalGuestOf(source).guests.length).toBeGreaterThan(3);
        expect(loadedGuestOf(source)).toEqual(optional?.optionalGuestOf(source));
    });
});
