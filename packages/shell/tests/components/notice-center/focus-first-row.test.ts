import { describe, expect, it } from 'vitest';

import { focusFirstRow } from '../../../src/components/notice-center/focus-first-row.js';

describe('where the focus lands as the list opens', () => {
    it('takes the first row, and leaves an absent list alone', () => {
        const list = document.createElement('ul');

        list.innerHTML = '<li tabindex="0">Uno</li><li tabindex="0">Dos</li>';
        document.body.append(list);
        focusFirstRow(list);

        expect(document.activeElement).toBe(list.firstElementChild);

        focusFirstRow(null);

        expect(document.activeElement).toBe(list.firstElementChild);
        list.remove();
    });
});
