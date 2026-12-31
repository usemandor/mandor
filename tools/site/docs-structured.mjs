import { jsonLdOf, organizationOf } from './structured-data.mjs';

/** The first written page of a section, where its name in the top bar leads. */
function openingOf({ nav, written }, section) {
    return section.groups
        .flatMap((id) => nav.groups[id].pages)
        .find(({ slug }) => written.has(slug))?.slug;
}

/** Where the page sits, as a result shows it: the documentation, its section and the page. */
function trailOf({ nav, written, code, slug, words, addressOf }) {
    const page = nav.pages.get(slug);
    const opening = openingOf({ nav, written }, page.section);
    const steps = [
        { name: words.home, slug: 'index' },
        { name: page.section[code], slug: opening },
        { name: page[code], slug },
    ];

    return {
        '@type': 'BreadcrumbList',
        itemListElement: steps
            .filter((step, index) => index !== 1 || ![undefined, 'index', slug].includes(step.slug))
            .map((step, index) => ({
                '@type': 'ListItem',
                position: index + 1,
                name: step.name,
                item: addressOf(step.slug),
            })),
    };
}

/** The page as an article: what it is about, its language and when it changed, if it is known. */
function articleOf({ nav, code, slug, fields, card, changed, siteUrl, addressOf }) {
    const address = addressOf(slug);

    return {
        '@type': 'TechArticle',
        '@id': `${address}#article`,
        headline: nav.pages.get(slug)[code],
        description: fields.description,
        url: address,
        image: card,
        inLanguage: code,
        ...(changed === undefined ? {} : { dateModified: changed }),
        author: { '@id': `${siteUrl}#organization` },
        publisher: { '@id': `${siteUrl}#organization` },
    };
}

/**
 * The script of structured data of a page of the documentation. Its texts are the ones written,
 * since JSON is no HTML and escapes by itself.
 */
export function docsDataOf(page) {
    const trail = page.slug === 'index' ? [] : [trailOf(page)];

    return jsonLdOf({
        '@context': 'https://schema.org',
        '@graph': [
            organizationOf({ siteUrl: page.siteUrl, words: page.siteWords }),
            articleOf(page),
            ...trail,
        ],
    });
}
