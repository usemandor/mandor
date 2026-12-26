import { describe, expect, it } from 'vitest';

import { inlineCost } from '../../../src/components/markdown/inline-cost.js';

describe('what pairing the marks of a text costs', () => {
    it('adds the square of each block, a list item and a table row being blocks of their own', () => {
        expect(inlineCost('*a* [b]\n*c*')).toBe(36);
        expect(inlineCost('*a*\n\n*b*')).toBe(8);
        expect(inlineCost('- [a]\n- [b]')).toBe(8);
        expect(inlineCost('|h|\n|---|\n|*a*|\n|*b*|')).toBe(8);
    });

    it('costs nothing for the code between fences', () => {
        expect(inlineCost('~~~\n*_[]\n~~~')).toBe(0);
        expect(inlineCost('  - ```js\n    a_b[0]\n    ```\n*c*')).toBe(4);
    });
});
