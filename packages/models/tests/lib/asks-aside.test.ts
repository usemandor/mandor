import { describe, expect, it } from 'vitest';

import { asksAside } from '../../src/lib/asks-aside.js';

const NONE = { altKey: false, ctrlKey: false, metaKey: false };

describe('asking to open beside', () => {
    it('is Alt, Ctrl or Cmd held, and nothing else', () => {
        expect(asksAside(NONE)).toBe(false);
        expect(asksAside({ ...NONE, altKey: true })).toBe(true);
        expect(asksAside({ ...NONE, ctrlKey: true })).toBe(true);
        expect(asksAside({ ...NONE, metaKey: true })).toBe(true);
    });
});
