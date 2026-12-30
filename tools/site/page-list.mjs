import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { parsePage } from './page-source.mjs';

/** The pages of a folder: the names of its HTML files without the extension, in order. */
async function slugsOf(folder) {
    const names = await readdir(folder);

    return names
        .filter((name) => name.endsWith('.html'))
        .map((name) => name.slice(0, -'.html'.length))
        .sort();
}

/** The pages written in a language; a language with no folder has none of its own. */
async function ownSlugs(siteDir, { code }) {
    return slugsOf(join(siteDir, 'pages', code)).catch(() => []);
}

/**
 * The pages of the site, each with the languages it is in: the home page, which is one page with
 * the words of each language, and the pages of text of the first language. A language has all of
 * those or none, in which case its pages lead to the ones of the first: with one missing the build
 * stops, so no menu or alternate link ever leads to a page that is not there.
 */
export async function pagesOfSite(siteDir, languages) {
    const [first] = languages;
    const slugs = await ownSlugs(siteDir, first);
    const written = [];

    for (const language of languages) {
        const own = await ownSlugs(siteDir, language);

        if (own.length > 0 && own.join() !== slugs.join()) {
            throw new Error(
                `site/pages/${language.code}/ has not the pages of site/pages/${first.code}/: ${own.join(', ')}.`,
            );
        }

        written.push(...(own.length > 0 ? [language] : []));
    }

    return [{ slug: 'index', languages }, ...slugs.map((slug) => ({ slug, languages: written }))];
}

/** Whether a language has the pages of text of its own. */
export function hasTexts(pages, language) {
    return pages.every(({ languages }) => languages.includes(language));
}

/** The source of a page: the home is one page for every language, told in the words of each. */
export async function sourceOf({ siteDir, words }, { code }, slug) {
    if (slug === 'index') {
        const { title, description } = words[code].home;

        return {
            name: 'site/home.html',
            page: {
                fields: { title, description },
                body: await readFile(join(siteDir, 'home.html'), 'utf8'),
            },
        };
    }

    const name = `site/pages/${code}/${slug}.html`;
    const source = await readFile(join(siteDir, 'pages', code, `${slug}.html`), 'utf8');

    return { name, page: parsePage(source, name) };
}
