import { appNamed } from '../publish/release-tag.mjs';

/** The license of both apps, at the address the SPDX list gives it. */
const LICENSE = 'https://spdx.org/licenses/AGPL-3.0-only.html';

const REPOSITORY = 'https://github.com/usemandor/mandor';

/** The mark of the organization: the icons of both apps in one, as its GitHub avatar shows it. */
const LOGO = 'brand/mandor.png';

/** The apps of the home page, each with its icon; its key names it, its section and its words. */
const APPS = [
    { key: 'request', icon: 'icons/request.png' },
    { key: 'realtime', icon: 'icons/realtime.png' },
];

/**
 * A script that carries structured data. The JSON is written from the data and every `<` is
 * escaped, so no text inside it can close the tag or open a comment.
 */
export function jsonLdOf(data) {
    const json = JSON.stringify(data, null, 4).replaceAll('<', '\\u003c');

    return `<script type="application/ld+json">\n${json}\n</script>`;
}

export function organizationOf({ siteUrl, words }) {
    return {
        '@type': 'Organization',
        '@id': `${siteUrl}#organization`,
        name: 'Mandor',
        url: siteUrl,
        logo: `${siteUrl}${LOGO}`,
        description: words.footer.statement,
        sameAs: [REPOSITORY],
    };
}

function websiteOf({ siteUrl, address, code }) {
    return {
        '@type': 'WebSite',
        '@id': `${address}#website`,
        name: 'Mandor',
        url: address,
        inLanguage: code,
        publisher: { '@id': `${siteUrl}#organization` },
    };
}

/** An app of the home page: free, under the AGPL, with its section and the downloads of the page. */
function applicationOf({ siteUrl, address, words }, { key, icon }) {
    return {
        '@type': 'SoftwareApplication',
        '@id': `${address}#${key}-app`,
        name: appNamed(key).product,
        url: `${address}#${key}`,
        description: words.seo[key],
        image: `${siteUrl}${icon}`,
        applicationCategory: 'DeveloperApplication',
        operatingSystem: 'Windows, macOS, Linux',
        offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD' },
        license: LICENSE,
        downloadUrl: `${address}#download`,
        publisher: { '@id': `${siteUrl}#organization` },
    };
}

function homeOf(context) {
    return {
        '@context': 'https://schema.org',
        '@graph': [
            organizationOf(context),
            websiteOf(context),
            ...APPS.map((app) => applicationOf(context, app)),
        ],
    };
}

/** The data of the pages that carry some, by page; every other page carries none. */
const DATA_OF = new Map([['index', homeOf]]);

/**
 * The script of structured data a page carries, or nothing for a page with none. `words` are
 * the words of its language as written, since JSON is no HTML and escapes by itself.
 *
 * @param {{ slug: string; siteUrl: string; address: string; code: string; words: object }} page
 */
export function structuredDataOf({ slug, ...context }) {
    const dataOf = DATA_OF.get(slug);

    return dataOf === undefined ? '' : jsonLdOf(dataOf(context));
}
