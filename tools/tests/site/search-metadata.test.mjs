import { rm } from 'node:fs/promises';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { landingPagesOf, WORDS } from './support/built-site.mjs';
import { buildForSearch, codesOf, factsOf, languageOf, widthOf } from './support/search-site.mjs';

/** The most a title shows in a result before it is cut, in characters. */
const TITLE_MAX = 60;

/** What a description needs to say something, and the most a result shows of it. */
const DESCRIPTION_MIN = 70;
const DESCRIPTION_MAX = 160;

/** What an image needs to say to a person who cannot see it: a sentence, not a file name. */
const ALT_MIN_WORDS = 4;
const FILE_NAME = /\.(?:png|jpe?g|webp|gif|svg|avif)\b/iu;

/** How many words a text has, in a language that writes spaces between them or in one that does not. */
function wordsIn(text) {
    const segments = new Intl.Segmenter(undefined, { granularity: 'word' }).segment(text);

    return [...segments].filter(({ isWordLike }) => isWordLike).length;
}

/** The pages that say the same text in a field of their facts, which no two pages should. */
function sharedIn(pages, facts, field) {
    const byText = Object.groupBy(pages, (page) => facts[page][field]);

    return Object.entries(byText).filter(([, sharing]) => sharing.length > 1);
}

describe('what each page tells a search engine and a person who cannot see it', () => {
    let outDir = '';
    let pages = [];
    let facts = {};

    beforeAll(async () => {
        outDir = await buildForSearch();
        pages = await landingPagesOf(outDir);
        facts = Object.fromEntries(
            await Promise.all(pages.map(async (page) => [page, await factsOf(outDir, page)])),
        );
    });

    afterAll(async () => {
        await rm(outDir, { recursive: true, maxRetries: 10, force: true });
    });

    it('gives every page a title of at most 60 characters', () => {
        expect(pages.length).toBeGreaterThan(10);

        for (const page of pages) {
            const { title } = facts[page];

            expect(widthOf(title), page).toBeGreaterThan(0);
            expect(widthOf(title), `${page}: ${title}`).toBeLessThanOrEqual(TITLE_MAX);
        }
    });

    it('gives every page a description of 70 to 160 characters', () => {
        for (const page of pages) {
            const { description } = facts[page];

            expect(description, page).not.toBeNull();
            expect(widthOf(description), `${page}: ${description}`).toBeGreaterThanOrEqual(
                DESCRIPTION_MIN,
            );
            expect(widthOf(description), `${page}: ${description}`).toBeLessThanOrEqual(
                DESCRIPTION_MAX,
            );
        }
    });

    it('gives no two pages the same title or the same description', () => {
        expect(sharedIn(pages, facts, 'title')).toEqual([]);
        expect(sharedIn(pages, facts, 'description')).toEqual([]);
    });

    it('names the locale of each page, and the locales it is also in', () => {
        for (const page of pages) {
            const code = languageOf(page);
            const others = codesOf(pages, page)
                .filter((other) => other !== code)
                .map((other) => WORDS[other].language.locale);

            expect(facts[page].locale, page).toBe(WORDS[code].language.locale);
            expect(facts[page].localeAlternates, page).toEqual(others);
        }
    });

    it('gives every page one first-level heading, with words in it', () => {
        for (const page of pages) {
            expect(facts[page].headings, page).toHaveLength(1);
            expect(facts[page].headings[0], page).not.toBe('');
        }
    });

    it('describes every image in words, or hides it when it only decorates', () => {
        const images = pages.flatMap((page) =>
            facts[page].images.map((image) => ({ page, ...image })),
        );

        expect(images.length).toBeGreaterThan(0);

        for (const { page, alt, hidden } of images) {
            expect(alt, `${page}: an image with no alt`).not.toBeNull();

            if (alt === '') {
                expect(hidden, `${page}: a decorative image must be hidden`).toBe('true');
            } else {
                expect(wordsIn(alt), `${page}: ${alt}`).toBeGreaterThanOrEqual(ALT_MIN_WORDS);
                expect(alt, page).not.toMatch(FILE_NAME);
            }
        }
    });
});
