import { readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { DOCS_URL } from '../../site/moved.mjs';

import { brokenOf, CODES, pagesOf } from './support/built-site.mjs';
import {
    buildDocsInTemp,
    copyOfSources,
    docsPagesOf,
    documentOf,
    writtenPagesOf,
} from './support/docs-site.mjs';
import { factsOf, languageOf, pageIn, sitemapEntriesOf, widthOf } from './support/search-site.mjs';

/** What the policy of a page forbids; its structured data is text that no browser runs. */
const INLINE = 'script:not([src], [type="application/ld+json"]), style, [style]';

const made = [];
let outDir;

beforeAll(async () => {
    outDir = await buildDocsInTemp();
    made.push(outDir);
});

afterAll(async () => {
    await Promise.all(
        made.map((folder) => rm(folder, { force: true, recursive: true, maxRetries: 10 })),
    );
});

/** The address a page of the documentation has, `index.html` being the folder it sits in. */
function addressOf(base, page) {
    return `${base}${page.replace(/(?:^|(?<=\/))index\.html$/u, '')}`;
}

/** Every page of every language, by its file from the root of the build. */
async function everyPage() {
    return writtenPagesOf(outDir);
}

describe('the documentation site', () => {
    it('writes the same pages in every language', async () => {
        const [first, ...others] = await Promise.all(
            CODES.map((code) => docsPagesOf(outDir, code)),
        );

        expect(first).toContain('index.html');
        expect(first).toContain('cli/run.html');

        for (const pages of others) {
            expect(pages).toEqual(first);
        }
    });

    it('leads nowhere broken, neither to a page nor to a heading', async () => {
        const pages = await pagesOf(outDir);
        const broken = await Promise.all(pages.map((page) => brokenOf(outDir, page, DOCS_URL)));

        expect(broken.flat()).toEqual([]);
    });

    it('says on every page that the apps are not signed and where to help', async () => {
        for (const page of await everyPage()) {
            const notice = (await documentOf(outDir, page)).querySelector('.unsigned');
            const links = [...notice.querySelectorAll('a')].map((link) =>
                link.getAttribute('href'),
            );

            expect(links[0], page).toMatch(/start\/install\.html#open$/u);
            expect(links[1], page).toBe('https://github.com/sponsors/joalvm');
        }
    });

    it('gives each page one heading, a short title and a description', async () => {
        const facts = await Promise.all((await everyPage()).map((page) => factsOf(outDir, page)));

        for (const { headings, title, description } of facts) {
            expect(headings).toHaveLength(1);
            expect(widthOf(title), title).toBeLessThanOrEqual(60);
            expect(widthOf(description), description).toBeGreaterThanOrEqual(70);
            expect(widthOf(description), description).toBeLessThanOrEqual(160);
        }
    });

    it.each(CODES)('repeats no title nor description among the pages in %s', async (code) => {
        const pages = (await everyPage()).filter((page) => languageOf(page) === code);
        const facts = await Promise.all(pages.map((page) => factsOf(outDir, page)));

        expect(pages.length).toBeGreaterThan(20);
        expect(new Set(facts.map(({ title }) => title)).size).toBe(pages.length);
        expect(new Set(facts.map(({ description }) => description)).size).toBe(pages.length);
    });

    it('names each page and its translation by its address on the domain of the docs', async () => {
        const entries = await sitemapEntriesOf(outDir);
        const robots = await readFile(join(outDir, 'robots.txt'), 'utf8');
        const pages = await everyPage();

        expect(DOCS_URL).toBe('https://docs.usemandor.com/');
        expect(robots).toContain(`Sitemap: ${DOCS_URL}sitemap.xml`);
        expect(entries.map(({ loc }) => loc).sort()).toEqual(
            pages.map((page) => addressOf(DOCS_URL, page)).sort(),
        );

        const { canonical, alternates } = await factsOf(outDir, pageIn('es', 'cli/run.html'));

        expect(canonical).toBe(`${DOCS_URL}es/cli/run.html`);
        expect(alternates).toEqual([
            ...CODES.map((code) => ({
                hreflang: code,
                href: `${DOCS_URL}${pageIn(code, 'cli/run.html')}`,
            })),
            { hreflang: 'x-default', href: `${DOCS_URL}cli/run.html` },
        ]);
    });

    it('moves to another address by changing one value', async () => {
        const url = 'https://usemandor.com/docs/';
        const moved = await buildDocsInTemp({ url });

        made.push(moved);

        const { canonical } = await factsOf(moved, 'cli/run.html');
        const missing = await readFile(join(moved, '404.html'), 'utf8');

        expect(canonical).toBe(`${url}cli/run.html`);
        expect(await readFile(join(moved, 'sitemap.xml'), 'utf8')).not.toContain('docs.usemandor');
        expect(await readFile(join(moved, 'robots.txt'), 'utf8')).toContain(`${url}sitemap.xml`);
        expect(missing).toContain('href="/docs/docs.css"');
    });

    it('runs and styles only with what it serves itself', async () => {
        for (const page of await everyPage()) {
            const document = await documentOf(outDir, page);
            const policy = document
                .querySelector('meta[http-equiv="Content-Security-Policy"]')
                .getAttribute('content');

            expect(policy).toContain("default-src 'none'");
            expect(policy).toContain("script-src 'self'");
            expect(policy).toContain("connect-src 'self'");
            expect(document.querySelectorAll(INLINE)).toHaveLength(0);
            expect(document.querySelectorAll('script[src*="//"]')).toHaveLength(0);
        }
    });

    it('marks the page in its navigation', async () => {
        const document = await documentOf(outDir, 'es/cli/run.html');
        const current = document.querySelector('.sidebar [aria-current="page"]');

        expect(current.getAttribute('href')).toBe('run.html');
    });

    it('links no page of the navigation that is not written yet', async () => {
        const siteDir = await copyOfSources();
        const navFile = join(siteDir, 'docs', 'nav.json');
        const nav = JSON.parse(await readFile(navFile, 'utf8'));

        nav.groups.cli.pages.push({ slug: 'cli/unwritten', en: 'Unwritten', es: 'Sin escribir' });
        await writeFile(navFile, JSON.stringify(nav));

        const built = await buildDocsInTemp({ siteDir });

        made.push(siteDir, built);

        const document = await documentOf(built, 'es/cli/run.html');
        const [entry] = document.querySelectorAll('.sidebar .pending');

        expect(entry.textContent).toContain('Sin escribir');
        expect(entry.textContent).toContain('pronto');
        expect(entry.querySelector('a')).toBeNull();
    });

    it('opens each page with what it does and closes it with the next step', async () => {
        const pages = (await everyPage()).filter((page) => !page.endsWith('index.html'));

        for (const page of pages) {
            const article = (await documentOf(outDir, page)).querySelector('article');
            const headings = [...article.querySelectorAll('h2')];

            expect(article.querySelector('h1 + p.lead'), page).not.toBeNull();
            expect(headings.at(-1).id, page).toBe('next');
        }
    });

    it('fills every gap of its own and keeps the variables of Mandor as written', async () => {
        const pages = await everyPage();
        const sources = await Promise.all(
            pages.map((page) => readFile(join(outDir, page), 'utf8')),
        );

        expect(sources.join('')).not.toMatch(/\{\{(?:docs|assets|site)\}\}/u);
        expect(sources.join('')).toContain('{{baseUrl}}');
    });
});

describe('the sources of the documentation', () => {
    async function refusalOf(breakIt) {
        const siteDir = await copyOfSources();

        made.push(siteDir);
        await breakIt(join(siteDir, 'docs', 'pages'));

        return buildDocsInTemp({ siteDir });
    }

    it('refuses a page written in one language only', async () => {
        await expect(refusalOf((pages) => rm(join(pages, 'es/cli/run.html')))).rejects.toThrow(
            'cli/run',
        );
    });

    it('refuses a page the navigation does not name', async () => {
        const stray = '<!--\ntitle: Stray\ndescription: Stray\n-->\n<h1>Stray</h1>\n';

        await expect(
            refusalOf(async (pages) => {
                await Promise.all(
                    CODES.map((code) => writeFile(join(pages, code, 'stray.html'), stray)),
                );
            }),
        ).rejects.toThrow('stray');
    });

    it('refuses a heading that cannot be linked to', async () => {
        await expect(
            refusalOf(async (pages) => {
                const file = join(pages, 'en/cli/run.html');
                const source = await readFile(file, 'utf8');

                await writeFile(file, `${source}\n<h2>Loose</h2>\n`);
            }),
        ).rejects.toThrow('Loose');
    });
});
