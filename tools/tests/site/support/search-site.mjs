import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { JSDOM } from 'jsdom';

import { buildSite } from '../../../site/build-site.mjs';

import { CODES } from './built-site.mjs';

const XHTML = 'http://www.w3.org/1999/xhtml';

/** A build of the site with no release into a folder of its own, which the caller removes. */
export async function buildForSearch() {
    const outDir = await mkdtemp(join(tmpdir(), 'mandor-site-'));

    await buildSite({ outDir, releases: [] });

    return outDir;
}

/** The language a built page is in, from the folder it sits in. */
export function languageOf(page) {
    const folder = page.split('/')[0];

    return CODES.slice(1).find((code) => code.toLowerCase() === folder) ?? CODES[0];
}

/** Where a page lives from the root of the site: the first language at the root, the rest in a folder. */
export function pageIn(code, slug) {
    return code === CODES[0] ? slug : `${code.toLowerCase()}/${slug}`;
}

/** How wide a text reads: a Chinese, Japanese or Korean character takes the room of two letters. */
export function widthOf(text) {
    return (
        text.length +
        (text.match(/[\u1100-\u11FF\u3000-\u9FFF\uAC00-\uD7AF\uFF00-\uFFEF]/gu) ?? []).length
    );
}

/** The languages a page of the landing was written in, in the order of the site. */
export function codesOf(pages, page) {
    const slug = languageOf(page) === CODES[0] ? page : page.slice(page.indexOf('/') + 1);
    const at = slug === '404.html' ? 'index.html' : slug;

    return CODES.filter((code) => pages.includes(pageIn(code, at)));
}

/** The address a built page is found at, `index.html` being the folder it sits in. */
export function addressOf(siteUrl, page) {
    return `${siteUrl}${page.replace(/(?:^|(?<=\/))index\.html$/u, '')}`;
}

function attributeOf(document, selector, name) {
    return document.querySelector(selector)?.getAttribute(name) ?? null;
}

/**
 * What a built page says to a search engine and to a person who cannot see it, read the way a
 * browser parses it: its head, its headings, its images and the data its scripts carry.
 */
export async function factsOf(outDir, page) {
    const { window } = new JSDOM(await readFile(join(outDir, page), 'utf8'));
    const { document } = window;

    try {
        return {
            title: document.title,
            description: attributeOf(document, 'meta[name="description"]', 'content'),
            robots: attributeOf(document, 'meta[name="robots"]', 'content'),
            canonical: attributeOf(document, 'link[rel="canonical"]', 'href'),
            url: attributeOf(document, 'meta[property="og:url"]', 'content'),
            locale: attributeOf(document, 'meta[property="og:locale"]', 'content'),
            localeAlternates: [
                ...document.querySelectorAll('meta[property="og:locale:alternate"]'),
            ].map((meta) => meta.getAttribute('content')),
            alternates: [...document.querySelectorAll('link[rel="alternate"][hreflang]')].map(
                (link) => ({
                    hreflang: link.getAttribute('hreflang'),
                    href: link.getAttribute('href'),
                }),
            ),
            headings: [...document.querySelectorAll('h1')].map((heading) =>
                heading.textContent.trim(),
            ),
            images: [...document.querySelectorAll('img')].map((image) => ({
                alt: image.getAttribute('alt'),
                hidden: image.getAttribute('aria-hidden'),
            })),
            scripts: [...document.querySelectorAll('script')].map((script) => ({
                type: script.getAttribute('type'),
                text: script.textContent,
            })),
            ids: [...document.querySelectorAll('[id]')].map((element) => element.id),
        };
    } finally {
        window.close();
    }
}

/** The pages the sitemap lists, each with the alternates it names and the tags it is made of. */
export async function sitemapEntriesOf(outDir) {
    const xml = await readFile(join(outDir, 'sitemap.xml'), 'utf8');
    const { window } = new JSDOM(xml, { contentType: 'application/xml' });

    try {
        return [...window.document.getElementsByTagName('url')].map((url) => ({
            loc: url.getElementsByTagName('loc')[0].textContent,
            tags: [...url.children].map((child) => child.tagName),
            alternates: [...url.getElementsByTagNameNS(XHTML, 'link')].map((link) => ({
                rel: link.getAttribute('rel'),
                hreflang: link.getAttribute('hreflang'),
                href: link.getAttribute('href'),
            })),
        }));
    } finally {
        window.close();
    }
}
