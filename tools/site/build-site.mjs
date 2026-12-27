import { execFileSync } from 'node:child_process';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

import { PUBLISHED_CONTRACT_REVISIONS } from '../../packages/schema/src/bundle/bundle-format.ts';

import { writeContract } from './contract-files.mjs';
import { downloadsMarkup } from './downloads-markup.mjs';
import { downloadsOf } from './downloads.mjs';
import { languagesOf, localesOf, switcherOf } from './languages.mjs';
import { DOCS_URL, writeMoved } from './moved.mjs';
import { slugsOfAll } from './page-list.mjs';
import { escapeHtml, escapeWords, fill, parsePage } from './page-source.mjs';
import { indexingOf, NOINDEX, robotsOf, SITEMAP_FILE, sitemapOf } from './search.mjs';
import { structuredDataOf } from './structured-data.mjs';

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');

/** Where GitHub Pages serves the site, at the domain of the project; canonical and alternate links name it in full. */
export const SITE_URL = 'https://usemandor.com/';

/** What the site serves from its source folder as it is. */
const ASSETS = ['styles.css', 'fonts', 'shots', 'glyphs', 'brand'];

/** The icons of the apps, taken from the apps so the page never shows an outdated one. */
const ICONS = [
    { from: 'apps/sync/resources/icon.png', to: 'icons/request.png' },
    { from: 'apps/async/resources/icon.png', to: 'icons/realtime.png' },
];

/**
 * The version of the newest release of each app, for the examples of the docs that name a file,
 * so they always name the file the page offers; `x.y.z` for an app with no release yet.
 */
function latestOf(downloads) {
    return Object.fromEntries(
        Object.entries(downloads).map(([app, offer]) => [
            app,
            escapeHtml(offer?.version ?? 'x.y.z'),
        ]),
    );
}

/** The address of a page from the folder of its language: the index is the folder itself. */
function pathOf(slug) {
    return slug === 'index' ? '' : `${slug}.html`;
}

function fileOf(slug) {
    return slug === 'index' ? 'index.html' : `${slug}.html`;
}

/** The address of a page in a language, in full: its canonical one, the one the sitemap lists. */
function addressOf(language, slug) {
    return `${SITE_URL}${language.folder}${pathOf(slug)}`;
}

/** One page inside the layout, with every gap of both filled. */
function render({ layout, page, values, place, name }) {
    const body = fill(page.body, values, name);

    return fill(
        layout,
        {
            ...values,
            ...place,
            title: escapeHtml(page.fields.title),
            description: escapeHtml(page.fields.description),
            content: body,
        },
        'site/layout.html',
    );
}

/** The pages of one language, each written where its address says. */
async function writeLanguage({
    siteDir,
    outDir,
    layout,
    words,
    downloads,
    languages,
    language,
    slugs,
}) {
    const { code } = language;
    const values = {
        lang: code,
        dir: language.dir,
        site: SITE_URL,
        root: language.root,
        index: './',
        home: '',
        docs: `${DOCS_URL}${language.folder}`,
        t: escapeWords(words[code]),
        downloads: downloadsMarkup(downloads, { words: words[code].downloads, lang: code }),
        latest: latestOf(downloads),
    };

    await mkdir(join(outDir, language.folder), { recursive: true });

    for (const slug of slugs) {
        const name = `site/pages/${code}/${slug}.html`;
        const source = await readFile(join(siteDir, 'pages', code, `${slug}.html`), 'utf8');
        const page = parsePage(source, name);
        const place = {
            indexing: indexingOf({ slug, language, languages, addressOf }),
            locales: localesOf(languages, language),
            languages: switcherOf(
                languages,
                language,
                (to) => `${language.root}${to.folder}${pathOf(slug)}` || './',
            ),
            structured: structuredDataOf({
                slug,
                siteUrl: SITE_URL,
                address: addressOf(language, slug),
                code,
                words: words[code],
            }),
        };

        await writeFile(
            join(outDir, language.folder, fileOf(slug)),
            render({ layout, page, values, place, name }),
        );
    }
}

/**
 * The page GitHub Pages shows for an address it does not have, in the first language: it can be
 * served from any depth, so every address in it starts at the root of the site. It is no page to
 * find: it asks to stay out of search results, and names no address of its own, since it has none.
 */
async function writeMissing({ siteDir, outDir, layout, words, languages }) {
    const page = parsePage(await readFile(join(siteDir, '404.html'), 'utf8'), 'site/404.html');
    const [first] = languages;
    const root = new URL(SITE_URL).pathname;
    const values = {
        lang: first.code,
        dir: first.dir,
        site: SITE_URL,
        root,
        index: root,
        home: root,
        docs: DOCS_URL,
        t: escapeWords(words[first.code]),
    };
    const place = {
        indexing: NOINDEX,
        locales: localesOf(languages, first),
        languages: switcherOf(languages, first, (to) => `${root}${to.folder}`),
        structured: '',
    };

    await writeFile(
        join(outDir, '404.html'),
        render({ layout, page, values, place, name: 'site/404.html' }),
    );
}

/** What a crawler reads at the root: where it may go, and every page of the site by language. */
async function writeSearchFiles({ outDir, languages, slugs }) {
    await writeFile(join(outDir, 'robots.txt'), robotsOf(SITE_URL));
    await writeFile(join(outDir, SITEMAP_FILE), sitemapOf({ slugs, languages, addressOf }));
}

/**
 * Writes the site into `outDir`: the pages of each language around the layout, those that lead to
 * the documentation, the 404 page, `robots.txt` and the sitemap, the shared files, the published revisions of the contract of the
 * workspace file (its `schemas/` folder) and the icons of the apps.
 *
 * @param {{
 *     siteDir?: string;
 *     outDir: string;
 *     releases: readonly object[];
 *     repoRoot?: string;
 *     published?: readonly string[];
 * }} options
 */
export async function buildSite({
    siteDir = join(REPO_ROOT, 'site'),
    outDir,
    releases,
    repoRoot = REPO_ROOT,
    published = PUBLISHED_CONTRACT_REVISIONS,
}) {
    const layout = await readFile(join(siteDir, 'layout.html'), 'utf8');
    const words = JSON.parse(await readFile(join(siteDir, 'i18n.json'), 'utf8'));
    const downloads = downloadsOf(releases);
    const languages = languagesOf(words);
    const slugs = await slugsOfAll(siteDir, languages);

    await rm(outDir, { force: true, recursive: true });
    await mkdir(outDir, { recursive: true });

    for (const language of languages) {
        await writeLanguage({
            siteDir,
            outDir,
            layout,
            words,
            downloads,
            languages,
            language,
            slugs,
        });
        await writeMoved({ outDir, language, words: words[language.code].moved });
    }

    await writeMissing({ siteDir, outDir, layout, words, languages });
    await writeSearchFiles({ outDir, languages, slugs });

    for (const asset of ASSETS) {
        await cp(join(siteDir, asset), join(outDir, asset), { recursive: true });
    }

    await writeContract({ repoRoot, outDir, siteUrl: SITE_URL, published });

    for (const { from, to } of ICONS) {
        await mkdir(dirname(join(outDir, to)), { recursive: true });
        await cp(join(repoRoot, from), join(outDir, to));
    }
}

/** The releases of the repository as the API lists them, one JSON object per line. */
function releasesFromGitHub() {
    const fields =
        '.[] | {tag_name, draft, prerelease, html_url, assets: [.assets[] | {name, size, browser_download_url}]}';
    const output = execFileSync(
        'gh',
        ['api', '--paginate', 'repos/usemandor/mandor/releases', '--jq', fields],
        { encoding: 'utf8' },
    );

    return output
        .split('\n')
        .filter((line) => line.trim() !== '')
        .map((line) => JSON.parse(line));
}

async function main() {
    const { values } = parseArgs({
        options: { releases: { type: 'string' }, out: { type: 'string' } },
    });
    const releases =
        values.releases === undefined
            ? releasesFromGitHub()
            : JSON.parse(await readFile(values.releases, 'utf8'));
    const outDir = values.out ?? join(REPO_ROOT, 'site/out');

    await buildSite({ outDir, releases });
    process.stdout.write(`Site written to ${outDir}\n`);
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
    await main();
}
