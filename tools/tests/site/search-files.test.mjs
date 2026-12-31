import { readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { SITE_URL } from '../../site/build-site.mjs';

import { CODES, exists, landingPagesOf } from './support/built-site.mjs';
import {
    addressOf,
    buildForSearch,
    codesOf,
    factsOf,
    languageOf,
    pageIn,
    sitemapEntriesOf,
} from './support/search-site.mjs';

describe('what a search engine reads at the root of the site', () => {
    let outDir = '';
    let pages = [];
    let found = [];
    let entries = [];

    beforeAll(async () => {
        outDir = await buildForSearch();
        pages = await landingPagesOf(outDir);
        found = pages.filter((page) => page !== '404.html');
        entries = await sitemapEntriesOf(outDir);
    });

    afterAll(async () => {
        await rm(outDir, { recursive: true, maxRetries: 10, force: true });
    });

    it('lets every crawler read everything, and says where the sitemap is', async () => {
        const robots = await readFile(join(outDir, 'robots.txt'), 'utf8');

        expect(robots).toBe(`User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}sitemap.xml\n`);
    });

    it('lists every page in every language once, and nothing else', () => {
        const expected = found.map((page) => addressOf(SITE_URL, page)).sort();

        expect(found.length).toBeGreaterThan(10);
        expect(entries.map((entry) => entry.loc).sort()).toEqual(expected);
    });

    it('gives each page the page in every language it is in, itself included, and the first one as default', () => {
        for (const { loc, alternates } of entries) {
            const page = found.find((candidate) => addressOf(SITE_URL, candidate) === loc);

            expect(page, loc).toBeDefined();

            const slug = languageOf(page) === CODES[0] ? page : page.slice(page.indexOf('/') + 1);
            const first = addressOf(SITE_URL, pageIn(CODES[0], slug));

            expect(alternates, loc).toEqual([
                ...codesOf(found, page).map((code) => ({
                    rel: 'alternate',
                    hreflang: code,
                    href: addressOf(SITE_URL, pageIn(code, slug)),
                })),
                { rel: 'alternate', hreflang: 'x-default', href: first },
            ]);
        }
    });

    it('names no date in a build that knows none, rather than the one of the build', () => {
        for (const { loc, tags } of entries) {
            expect(new Set(tags), loc).toEqual(new Set(['loc', 'xhtml:link']));
        }
    });

    it('says what each page says of itself: the address in its head is the one in the sitemap', async () => {
        for (const page of found) {
            const facts = await factsOf(outDir, page);
            const entry = entries.find(({ loc }) => loc === addressOf(SITE_URL, page));

            expect(facts.canonical, page).toBe(entry.loc);
            expect(facts.url, page).toBe(entry.loc);
            expect(facts.alternates, page).toEqual(
                entry.alternates.map(({ hreflang, href }) => ({ hreflang, href })),
            );
            expect(facts.robots, page).toBeNull();
        }
    });

    it('keeps the 404 page and the files of the schemas out of the sitemap', async () => {
        const locs = entries.map(({ loc }) => loc);

        expect(pages).toContain('404.html');
        expect(await exists(join(outDir, 'schemas/index.json'))).toBe(true);
        expect(locs.filter((loc) => loc.includes('404'))).toEqual([]);
        expect(locs.filter((loc) => !loc.endsWith('/') && !loc.endsWith('.html'))).toEqual([]);
        expect(locs.filter((loc) => loc.includes('/schemas/'))).toEqual([]);
    });

    it('asks the 404 page to stay out of the results, with no address of its own', async () => {
        const facts = await factsOf(outDir, '404.html');

        expect(facts.robots).toBe('noindex');
        expect(facts.canonical).toBeNull();
        expect(facts.url).toBeNull();
        expect(facts.alternates).toEqual([]);
    });
});
