import { describe, expect, it } from 'vitest';

import { SENTENCES, WORDS } from '../../src/dynamic/data/lorem.js';
import {
    dynamicLoremParagraph,
    dynamicLoremSentence,
    dynamicLoremWord,
} from '../../src/dynamic/dynamic-text.js';

describe('made-up text', () => {
    it('is a word, a sentence or a few sentences of the lists, none of them twice', () => {
        for (let attempt = 0; attempt < 200; attempt += 1) {
            const paragraph = dynamicLoremParagraph().split(/(?<=\.) /u);

            expect(WORDS).toContain(dynamicLoremWord());
            expect(SENTENCES).toContain(dynamicLoremSentence());
            expect(new Set(paragraph).size).toBe(paragraph.length);
            expect(paragraph.length).toBeGreaterThanOrEqual(3);
            expect(paragraph.length).toBeLessThanOrEqual(5);
            expect(paragraph.every((sentence) => SENTENCES.includes(sentence))).toBe(true);
        }
    });
});
