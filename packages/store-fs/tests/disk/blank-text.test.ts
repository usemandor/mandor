import { describe, expect, it } from 'vitest';
import { Document, parseDocument } from 'yaml';

import { isBlankText, quoteBlankTexts } from '../../src/disk/blank-text.js';

describe('a text with nothing visible', () => {
    it('is one of spaces, tabs and line breaks alone', () => {
        expect(['', ' ', '\t\r\n'].every(isBlankText)).toBe(true);
        expect(isBlankText(' a ')).toBe(false);
        expect(isBlankText(null)).toBe(false);
    });

    it('is put in double quotes, and no other text is', () => {
        const document = new Document({ blank: '  \n', word: 'a', number: 1 });

        quoteBlankTexts(document);

        expect(document.toString()).toBe('blank: " \\ \\n"\nword: a\nnumber: 1\n');
        expect(parseDocument(document.toString()).toJS()).toEqual(document.toJS());
    });
});
