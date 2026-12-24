import { describe, expect, it } from 'vitest';

import { entryUnder } from '../../../../src/renderer/activity/lib/entry-under.js';

describe('the row an event happened over', () => {
    it('is the entry of the closest row around what was touched', () => {
        const row = document.createElement('div');
        const cell = document.createElement('span');

        row.setAttribute('data-entry', 'e1');
        row.append(cell);

        expect(entryUnder(cell)).toBe('e1');
    });

    it('is none outside every row, and none for what is no element', () => {
        expect(entryUnder(document.createElement('span'))).toBeNull();
        expect(entryUnder(new EventTarget())).toBeNull();
    });
});
