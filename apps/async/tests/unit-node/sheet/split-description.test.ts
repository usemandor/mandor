import { describe, expect, it } from 'vitest';

import { splitDescription } from '../../../src/renderer/sheet/lib/split-description.js';

describe('the first paragraph of a description and what follows it', () => {
    it('leads with the first paragraph and keeps the rest for its own part', () => {
        const markdown = 'Asks for `prices`\nof two pairs.\n\n### Notes\n\n- one';

        expect(splitDescription(markdown)).toEqual({
            lead: 'Asks for `prices`\nof two pairs.',
            rest: '### Notes\n\n- one',
        });
    });

    it('ends the paragraph where a list, a heading, a quote or a fence cuts it short', () => {
        for (const block of ['- one', '1. one', '# Title', '> said', '```\ncode\n```']) {
            expect(splitDescription(`Before\n${block}`)).toEqual({ lead: 'Before', rest: block });
        }

        // Its indentation is all that says that this one is code.
        expect(splitDescription('Before\n\n    code').rest).toBe('    code');
    });

    it('has no lead when the description opens with something that is no paragraph', () => {
        const openings = [
            '# Title',
            '- one',
            '* one',
            '2) two',
            '> said',
            '```json\n{}\n```',
            '~~~\nx\n~~~',
            '| a |\n| - |',
            'Title\n===',
            'Title\n---',
            'a | b\n--|--',
            '<p>raw</p>',
            '    code',
            '***',
            '![shot](a.png)',
        ];

        for (const markdown of openings) {
            expect(splitDescription(markdown)).toEqual({ lead: '', rest: markdown });
        }
    });

    it('keeps the whole description below when the paragraph runs past two lines', () => {
        const long = 'word '.repeat(30).trim();

        expect(splitDescription(long)).toEqual({ lead: long, rest: long });
        expect(splitDescription(`${long}\n\nmore`).rest).toBe(`${long}\n\nmore`);
    });

    it('gives the links of the paragraph the addresses written under it', () => {
        const address = '[api]: https://example.com/docs';

        expect(splitDescription(`Read the [docs][api].\n\n- one\n\n${address}`)).toEqual({
            lead: `Read the [docs][api].\n\n${address}`,
            rest: `- one\n\n${address}`,
        });
    });

    it('has nothing below when all that is left are those addresses', () => {
        const address = '[api]: https://example.com/docs';

        expect(splitDescription(`Read the [docs][api].\n\n${address}`).rest).toBe('');
        expect(splitDescription(address)).toEqual({ lead: '', rest: '' });
    });

    it('has no lead when an address opens the description', () => {
        const markdown = '[api]: https://example.com/docs\n\nRead the [docs][api].';

        expect(splitDescription(markdown)).toEqual({ lead: '', rest: markdown });
    });

    it('keeps the whole description below when the paragraph has a footnote', () => {
        const markdown = 'Asks once[^1].\n\n[^1]: And never again.';

        expect(splitDescription(markdown)).toEqual({ lead: 'Asks once[^1].', rest: markdown });
    });

    it('has neither for a blank one', () => {
        expect(splitDescription('')).toEqual({ lead: '', rest: '' });
        expect(splitDescription('  \n\n ')).toEqual({ lead: '', rest: '' });
    });

    it('reads lines ended the way another system ends them', () => {
        expect(splitDescription('One\r\n\r\nTwo')).toEqual({ lead: 'One', rest: 'Two' });
    });
});
