import { posix } from 'node:path';

import { SITE_URL } from './build-site.mjs';
import { docsDataOf } from './docs-structured.mjs';
import { docsChangesOf } from './page-dates.mjs';
import { indexingOf } from './search.mjs';

/** The picture a link to the documentation shows where it is shared: the one of the site. */
export const CARD = `${SITE_URL}shots/card.png`;

export function fileOf(slug) {
    return `${slug}.html`;
}

/** The address of a page in a language, in full; an index is the folder it sits in. */
export function addressOf(url) {
    return (language, slug) =>
        `${url}${language.folder}${fileOf(slug).replace(/(?:^|(?<=\/))index\.html$/u, '')}`;
}

/** Every address a page needs, told from the folder it sits in. */
export function placesOf({ url, languages }, language, slug) {
    const deep = slug.split('/').length - 1;
    const docs = '../'.repeat(deep) || './';
    const out = `${'../'.repeat(deep)}${language.root}` || './';

    return {
        docs,
        assets: out,
        href: (to) => posix.relative(posix.dirname(fileOf(slug)), fileOf(to)),
        indexing: indexingOf({ slug, language, languages, addressOf: addressOf(url) }),
        switchTo: (to) => `${out}${to.folder}${fileOf(slug)}`,
    };
}

/** The structured data of a page, from what the build knows of it. */
export function structuredOf(build, { language, slug, page }) {
    return docsDataOf({
        nav: build.nav,
        written: build.written,
        code: language.code,
        slug,
        fields: page.fields,
        words: build.strings[language.code],
        siteWords: build.siteWords[language.code],
        siteUrl: SITE_URL,
        card: CARD,
        changed: docsChangesOf(build.dates)(language, slug),
        addressOf: (to) => addressOf(build.url)(language, to),
    });
}
