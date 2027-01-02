import { rm } from 'node:fs/promises';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { SITE_URL } from '../../site/build-site.mjs';
import { DOCS_URL } from '../../site/moved.mjs';

import { CODES, documentOf, WORDS } from './support/built-site.mjs';
import { buildDocsInTemp, writtenPagesOf } from './support/docs-site.mjs';
import { addressOf, factsOf, languageOf, sitemapEntriesOf } from './support/search-site.mjs';

const CHANGED = '2026-02-01T10:00:00Z';
const DATED = 'site/docs/pages/es/request/auth.html';

let outDir = '';
let pages = [];

beforeAll(async () => {
    outDir = await buildDocsInTemp({ dates: new Map([[DATED, CHANGED]]) });
    pages = await writtenPagesOf(outDir);
});

afterAll(async () => {
    await rm(outDir, { recursive: true, maxRetries: 10, force: true });
});

/** The data a page carries, by its type. */
async function dataOf(page) {
    const { scripts } = await factsOf(outDir, page);
    const [script, ...others] = scripts.filter(({ type }) => type === 'application/ld+json');

    expect(others, page).toEqual([]);
    expect(script.text, page).not.toContain('<');

    return Object.groupBy(JSON.parse(script.text)['@graph'], (node) => node['@type']);
}

describe('what a page of the documentation tells a search engine', () => {
    it('is an article in the language of the page, at its own address', async () => {
        for (const page of pages) {
            const {
                TechArticle: [article],
                Organization: [organization],
            } = await dataOf(page);
            const { description, canonical } = await factsOf(outDir, page);

            expect(article.url, page).toBe(canonical);
            expect(article.description, page).toBe(description);
            expect(article.inLanguage, page).toBe(languageOf(page));
            expect(article.headline, page).not.toBe('');
            expect(article.publisher['@id'], page).toBe(organization['@id']);
        }
    });

    it('sits in a trail that starts at the home, ends at the page and repeats no step', async () => {
        const addresses = new Set(pages.map((page) => addressOf(DOCS_URL, page)));
        const homes = new Set(CODES.map((code) => (code === 'en' ? '' : `${code}/`)));

        for (const page of pages) {
            const { BreadcrumbList: [trail] = [] } = await dataOf(page);
            const at = addressOf(DOCS_URL, page);

            if (homes.has(at.slice(DOCS_URL.length))) {
                expect(trail, page).toBeUndefined();
            } else {
                const items = trail.itemListElement.map(({ item }) => item);

                expect(homes, page).toContain(items[0].slice(DOCS_URL.length));
                expect(items.at(-1), page).toBe(at);
                expect(new Set(items).size, page).toBe(items.length);
                expect(
                    items.filter((item) => !addresses.has(item)),
                    page,
                ).toEqual([]);
            }
        }
    });

    it('shows the picture of the site where its link is shared, told in its language', async () => {
        for (const page of [...pages, '404.html']) {
            const document = await documentOf(outDir, page);
            const contentOf = (name) =>
                document.querySelector(`meta[${name}]`).getAttribute('content');

            expect(contentOf('property="og:image"'), page).toBe(`${SITE_URL}shots/card.png`);
            expect(contentOf('property="og:image:alt"'), page).toBe(WORDS[languageOf(page)].card);
            expect(contentOf('name="twitter:card"'), page).toBe('summary_large_image');
        }
    });

    it('names when a page changed, and nothing for one it does not know', async () => {
        const entries = await sitemapEntriesOf(outDir);
        const dated = entries.filter(({ tags }) => tags.includes('lastmod'));

        expect(dated.map(({ loc }) => loc)).toEqual([`${DOCS_URL}es/request/auth.html`]);

        const {
            TechArticle: [known],
        } = await dataOf('es/request/auth.html');
        const {
            TechArticle: [unknown],
        } = await dataOf('request/auth.html');

        expect(known.dateModified).toBe(CHANGED);
        expect(unknown).not.toHaveProperty('dateModified');
    });

    /** Two languages that share a word used to share the whole title. */
    it('repeats no title in any language', async () => {
        const titles = await Promise.all(
            pages.map(async (page) => (await factsOf(outDir, page)).title),
        );

        expect(titles.filter((title, index) => titles.indexOf(title) !== index)).toEqual([]);
    });
});
