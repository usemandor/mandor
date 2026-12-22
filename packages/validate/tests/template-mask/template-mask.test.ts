import { describe, expect, it } from 'vitest';

import { maskedTemplates, templateRanges } from '../../src/template-mask/template-mask.js';

describe('a template read as the value it stands for', () => {
    it('stands a bare template in for a number of the same width', () => {
        expect(maskedTemplates('{"n": {{count}}}')).toBe('{"n": 111111111}');
    });

    /** Every offset of the text survives, so a mark on the masked text lands on the real one. */
    it('keeps the width of every template, inside a string too', () => {
        const text = '{"a": "{{x}}", "b": {{y}} }';

        expect(maskedTemplates(text)).toBe('{"a": "11111", "b": 11111 }');
    });

    it('leaves a text without templates as it is', () => {
        expect(maskedTemplates('{ "a": "{ b }" }')).toBe('{ "a": "{ b }" }');
    });

    /**
     * A template is one word. Left open, `{{x` must not run on to a `}}` that belongs to some other
     * string, or the quotes between them go blind and a healthy text reads broken.
     */
    it('does not cross a quote on its way to the closing braces', () => {
        const text = '{"a": "{{x", "b": "y}}"}';

        expect(maskedTemplates(text)).toBe(text);
        expect(templateRanges(text)).toEqual([]);
    });

    it('does not cross a backslash or a line break', () => {
        expect(maskedTemplates('{{a\\nb}}')).toBe('{{a\\nb}}');
        expect(maskedTemplates('{{a\nb}}')).toBe('{{a\nb}}');
        expect(templateRanges('{{a\nb}}')).toEqual([]);
    });

    it('says where each template stands', () => {
        expect(templateRanges('{"a": "{{x}}", "b": {{y}} }')).toEqual([
            { from: 7, to: 12 },
            { from: 20, to: 25 },
        ]);
        expect(templateRanges('{}')).toEqual([]);
    });
});
