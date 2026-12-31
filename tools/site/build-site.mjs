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
import { legalNavOf } from './legal-nav.mjs';
import { DOCS_URL, writeMoved } from './moved.mjs';
import { hasTexts, pagesOfSite, sourceOf } from './page-list.mjs';
import { escapeHtml, escapeWords, fill, parsePage } from './page-source.mjs';
import { glyphsMarkup, shotsMarkup } from './pictures.mjs';
import { indexingOf, NOINDEX, robotsOf, SITEMAP_FILE, sitemapOf } from './search.mjs';
import { structuredDataOf } from './structured-data.mjs';

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');

/** Where GitHub Pages serves the site, at the domain of the project; canonical and alternate links name it in full. */
export const SITE_URL = 'https://usemandor.com/';

/** What the site serves from its source folder as it is. */
const ASSETS = ['styles.css', 'language.js', 'theme.js', 'fonts', 'shots', 'brand'];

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

/** What the gaps of a page of a language stand for, whatever page it is. */
function valuesOf(build, language) {
    const { code, folder, root } = language;
    const words = build.words[code];
    const shots = { code, root, words: escapeWords(words).home.shots };

    return {
        lang: code,
        dir: language.dir,
        site: SITE_URL,
        root,
        index: './',
        legal: hasTexts(build.pages, language) ? '' : root,
        docs: `${DOCS_URL}${folder}`,
        t: escapeWords(words),
        downloads: downloadsMarkup(build.downloads, { words: words.downloads, lang: code, root }),
        latest: latestOf(build.downloads),
        glyph: build.glyphs,
        shot: shotsMarkup(shots),
    };
}

/** The pages of one language, each written where its address says. */
async function writeLanguage(build, language) {
    const { code } = language;
    const values = valuesOf(build, language);

    await mkdir(join(build.outDir, language.folder), { recursive: true });

    for (const { slug, languages } of build.pages.filter((page) =>
        page.languages.includes(language),
    )) {
        const { name, page } = await sourceOf(build, language, slug);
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
                words: build.words[code],
            }),
        };

        await writeFile(
            join(build.outDir, language.folder, fileOf(slug)),
            render({
                layout: build.layout,
                page,
                values: { ...values, legalPages: legalNavOf(slug, build.words[code].footer) },
                place,
                name,
            }),
        );
    }
}

/**
 * The page GitHub Pages shows for an address it does not have, in the first language: it can be
 * served from any depth, so every address in it starts at the root of the site. It is no page to
 * find: it asks to stay out of search results, and names no address of its own, since it has none.
 */
async function writeMissing({ siteDir, outDir, layout, words, languages, glyphs }) {
    const page = parsePage(await readFile(join(siteDir, '404.html'), 'utf8'), 'site/404.html');
    const [first] = languages;
    const root = new URL(SITE_URL).pathname;
    const values = {
        lang: first.code,
        dir: first.dir,
        site: SITE_URL,
        root,
        index: root,
        legal: root,
        docs: DOCS_URL,
        t: escapeWords(words[first.code]),
        glyph: glyphs,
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
async function writeSearchFiles({ outDir, pages }) {
    await writeFile(join(outDir, 'robots.txt'), robotsOf(SITE_URL));
    await writeFile(join(outDir, SITEMAP_FILE), sitemapOf({ pages, addressOf }));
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
    const pages = await pagesOfSite(siteDir, languages);
    const glyphs = glyphsMarkup(join(siteDir, 'glyphs'));
    const build = { siteDir, outDir, layout, words, downloads, languages, pages, glyphs };

    await rm(outDir, { force: true, recursive: true });
    await mkdir(outDir, { recursive: true });

    for (const language of languages) {
        await writeLanguage(build, language);
        await writeMoved({ outDir, language, words: words[language.code].moved });
    }

    await writeMissing(build);
    await writeSearchFiles(build);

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
