import { describe, expect, it } from 'vitest';

import { clashText } from '../../src/clash/clash-text.js';

describe('the text of a file in conflict with the sides picked', () => {
    it('writes the side picked and nothing when the pick deletes the file', () => {
        const input = { path: 'a.yaml', base: 'name: a\n', ours: null, theirs: 'name: c\n' };

        expect(clashText(input, { '': 'ours' })).toBeNull();
        expect(clashText(input, { '': 'theirs' })).toBe('name: c\n');
    });
});
