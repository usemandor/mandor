import { alternatesOf, HEAD_BREAK, hreflangsOf } from './languages.mjs';
import { escapeHtml } from './page-source.mjs';

/** The line of the head of a page that stays out of search results. */
export const NOINDEX = '<meta name="robots" content="noindex" />';

/** The name of the sitemap in the root of the site, where `robots.txt` points to it. */
export const SITEMAP_FILE = 'sitemap.xml';

const SITEMAP_NAMESPACES =
    'xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml"';

/** What a crawler may read: everything, and where the sitemap is. */
export function robotsOf(siteUrl) {
    return ['User-agent: *', 'Allow: /', '', `Sitemap: ${siteUrl}${SITEMAP_FILE}`, ''].join('\n');
}

/**
 * The lines of the head of a page that is to be found: its own address, and the page in every
 * language. `addressOf(language, slug)` is the address a page has, the one the sitemap lists.
 */
export function indexingOf({ slug, language, languages, addressOf }) {
    const address = escapeHtml(addressOf(language, slug));

    return [
        `<link rel="canonical" href="${address}" />`,
        `<meta property="og:url" content="${address}" />`,
        alternatesOf(languages, (to) => addressOf(to, slug)),
    ].join(HEAD_BREAK);
}

/** One page in one language, with the page in every language, itself included. */
function entryOf({ slug, language, languages, addressOf, changedOn }) {
    const changed = changedOn(language, slug);
    const alternates = hreflangsOf(languages, (to) => addressOf(to, slug)).map(
        ({ hreflang, href }) =>
            `        <xhtml:link rel="alternate" hreflang="${hreflang}" href="${escapeHtml(href)}" />`,
    );

    return [
        '    <url>',
        `        <loc>${escapeHtml(addressOf(language, slug))}</loc>`,
        ...(changed === undefined ? [] : [`        <lastmod>${changed}</lastmod>`]),
        ...alternates,
        '    </url>',
    ].join('\n');
}

/**
 * Every page of the site in every language it is in, each with its alternates and the date its
 * source last changed. A date `changedOn(language, slug)` does not know is left out: the time of a
 * build says nothing about its page.
 */
export function sitemapOf({ pages, addressOf, changedOn }) {
    const entries = pages.flatMap(({ slug, languages }) =>
        languages.map((language) => entryOf({ slug, language, languages, addressOf, changedOn })),
    );

    return [
        '<?xml version="1.0" encoding="UTF-8"?>',
        `<urlset ${SITEMAP_NAMESPACES}>`,
        ...entries,
        '</urlset>',
        '',
    ].join('\n');
}
