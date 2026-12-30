import { describe, expect, it } from 'vitest';

import { inkRef } from '../../src/lib/ink-ref.js';

describe('the colour handed to an element', () => {
    it('is set on the node, and a node that is gone is left alone', () => {
        const element = document.createElement('span');

        inkRef('#111111')(element);
        inkRef('#222222')(null);

        expect(element.style.getPropertyValue('--ink')).toBe('#111111');
    });
});
