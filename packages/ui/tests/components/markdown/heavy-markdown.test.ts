import { describe, expect, it } from 'vitest';

import { isTooHeavyToDraw } from '../../../src/components/markdown/heavy-markdown.js';

const LIMIT = 256 * 1024;

describe('a text too heavy to draw as markdown', () => {
    it('draws a doc as long and as nested as people write them', () => {
        const nested = ['- one', '  - two', '    - three', '> quote', '> > inside'].join('\n');

        expect(isTooHeavyToDraw(nested.repeat(1_000), LIMIT)).toBe(false);
    });

    it('is a text past what the parser reads at once', () => {
        expect(isTooHeavyToDraw('a'.repeat(LIMIT + 1), LIMIT)).toBe(true);
    });

    it('is read as any other once the limit reaches it', () => {
        expect(isTooHeavyToDraw('a'.repeat(LIMIT + 1), 2 * LIMIT)).toBe(false);
    });

    it('is a text that nests deeper than any doc means to', () => {
        expect(isTooHeavyToDraw(`intro\n${'>'.repeat(129)} quote`, LIMIT)).toBe(true);
        expect(isTooHeavyToDraw(`intro\n${' '.repeat(200)}- item`, LIMIT)).toBe(true);
    });
});
