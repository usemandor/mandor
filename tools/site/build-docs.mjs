import { cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join, posix } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

import { PUBLISHED_CONTRACT_REVISIONS } from '../../packages/schema/src/bundle/bundle-format.ts';
import { SITE_URL } from './build-site.mjs';
import { contractGapsOf } from './contract-files.mjs';
import { contentOf, textOf, tocOf } from './docs-content.mjs';
import { crumbsMarkup, navOf, pagerMarkup, sectionsMarkup, sidebarMarkup } from './docs-nav.mjs';
import { toolsByName } from './docs-tools.mjs';
import { languagesOf, localesOf, switcherOf } from './languages.mjs';
import { DOCS_URL } from './moved.mjs';
import { escapeHtml, escapeWords, fill, parsePage } from './page-source.mjs';
import { indexingOf, NOINDEX, robotsOf, SITEMAP_FILE, sitemapOf } from './search.mjs';

const SITE_DIR = join(dirname(fileURLToPath(import.meta.url)), '../../site');
const CONTRACT = contractGapsOf(SITE_URL, PUBLISHED_CONTRACT_REVISIONS);

/** What the documentation serves as it is, from the folders of the site. */
const ASSETS = [
    ['docs/docs.css', 'docs.css'],
    ['docs/scripts', 'scripts'],
    ['docs/shots', 'shots'],
    ['fonts', 'fonts'],
    ['brand', 'brand'],
];

function fileOf(slug) {
    return `${slug}.html`;
}

/** The address of a page in a language, in full; an index is the folder it sits in. */
function addressOf(url) {
    return (language, slug) =>
        `${url}${language.folder}${fileOf(slug).replace(/(?:^|(?<=\/))index\.html$/u, '')}`;
}

async function sourcesOf(docsDir, { code }) {
    const folder = join(docsDir, 'pages', code);
    const files = await readdir(folder, { recursive: true });

    return files
        .map((file) => file.replaceAll('\\', '/'))
        .filter((file) => file.endsWith('.html'))
        .map((file) => file.slice(0, -'.html'.length))
        .sort();
}

/** The pages written, which every language has and the navigation names, or the build stops. */
async function writtenOf(docsDir, languages, nav) {
    const sets = await Promise.all(languages.map((language) => sourcesOf(docsDir, language)));
    const written = new Set(sets.flat());

    for (const slug of written) {
        const missing = languages.filter((language, index) => !sets[index].includes(slug));

        if (missing.length > 0) {
            throw new Error(`${slug} is not written in ${missing.map(({ code }) => code).join()}.`);
        }

        if (!nav.pages.has(slug)) {
            throw new Error(`${slug} is in no group of site/docs/nav.json.`);
        }
    }

    return written;
}

/** Every address a page needs, told from the folder it sits in. */
function placesOf({ url, languages }, language, slug) {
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

/** The layout with a page inside: what the layout asks for that does not change by page. */
function render(build, { language, page, content, places, at }) {
    const words = escapeWords(build.strings[language.code]);
    const current = { ...at, words, code: language.code, written: build.written };

    return fill(
        build.layout,
        {
            lang: language.code,
            dir: language.dir,
            t: words,
            title: escapeHtml(page.fields.title),
            description: escapeHtml(page.fields.description),
            assets: places.assets,
            docs: places.docs,
            landing: `${SITE_URL}${language.folder}`,
            indexing: places.indexing,
            locales: localesOf(build.languages, language),
            languageName: escapeHtml(language.name),
            languages: switcherOf(build.languages, language, places.switchTo),
            sections: sectionsMarkup(build.nav, current),
            sidebar: sidebarMarkup(build.nav, current),
            crumbs: crumbsMarkup(build.nav, current),
            pager: pagerMarkup(build.nav, current),
            toc: tocOf(content.sections, words),
            content: content.html,
        },
        'site/docs/layout.html',
    );
}

/** What the search reads of a page: one entry for each place in it that can be opened. */
function entriesOf(build, language, { slug, page, content }) {
    const title = build.nav.pages.get(slug)[language.code];

    return content.sections.map(({ id, heading, text }) => ({
        p: title,
        s: heading,
        u: id === null ? fileOf(slug) : `${fileOf(slug)}#${id}`,
        x: id === null ? `${textOf(page.fields.description)} ${text}`.trim() : text,
    }));
}

async function writePage(build, language, slug) {
    const name = `site/docs/pages/${language.code}/${slug}.html`;
    const source = await readFile(
        join(build.docsDir, 'pages', language.code, fileOf(slug)),
        'utf8',
    );
    const page = parsePage(source, name);
    const places = placesOf(build, language, slug);
    const gaps = {
        docs: places.docs,
        assets: places.assets,
        site: `${SITE_URL}${language.folder}`,
        ...CONTRACT,
    };
    const words = build.strings[language.code];
    const reference = { tools: build.tools, texts: build.texts, code: language.code };
    const content = contentOf(page.body, { gaps, words, name, reference });
    const file = join(build.outDir, language.folder, fileOf(slug));
    const at = { slug, href: places.href };

    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, render(build, { language, page, content, places, at }));

    return entriesOf(build, language, { slug, page, content });
}

/** The pages of one language in the order of the navigation, and the index its search reads. */
async function writeLanguage(build, language) {
    const slugs = [...build.nav.pages.keys()].filter((slug) => build.written.has(slug));
    const entries = [];

    for (const slug of slugs) {
        entries.push(...(await writePage(build, language, slug)));
    }

    await writeFile(join(build.outDir, language.folder, 'search.json'), JSON.stringify(entries));
}

/** The page shown for an address that is not there, in the first language, from any depth. */
async function writeMissing(build) {
    const name = 'site/docs/404.html';
    const [language] = build.languages;
    const page = parsePage(await readFile(join(build.docsDir, '404.html'), 'utf8'), name);
    const root = new URL(build.url).pathname;
    const places = {
        docs: root,
        assets: root,
        indexing: NOINDEX,
        switchTo: (to) => `${root}${to.folder}`,
    };
    const gaps = { docs: root, assets: root, site: SITE_URL, ...CONTRACT };
    const words = build.strings[language.code];
    const reference = { tools: build.tools, texts: build.texts, code: language.code };
    const content = contentOf(page.body, { gaps, words, name, reference });
    const at = { slug: '404', href: (to) => `${root}${fileOf(to)}` };

    await writeFile(
        join(build.outDir, '404.html'),
        render(build, { language, page, content, places, at }),
    );
}

async function readJson(file) {
    return JSON.parse(await readFile(file, 'utf8'));
}

/**
 * Writes the documentation into `outDir`: the pages of each language around the layout, the
 * index of the search of each, the 404 page, `robots.txt`, the sitemap and the shared files.
 *
 * @param {{ siteDir?: string; outDir: string; url?: string; readTools?: typeof toolsByName }} options
 */
export async function buildDocs(options) {
    const { siteDir = SITE_DIR, outDir, url = DOCS_URL, readTools = toolsByName } = options;
    const docsDir = join(siteDir, 'docs');
    const languages = languagesOf(await readJson(join(siteDir, 'i18n.json')));
    const nav = navOf(await readJson(join(docsDir, 'nav.json')));
    const build = {
        docsDir,
        outDir,
        url,
        languages,
        nav,
        written: await writtenOf(docsDir, languages, nav),
        strings: await readJson(join(docsDir, 'strings.json')),
        layout: await readFile(join(docsDir, 'layout.html'), 'utf8'),
        tools: await readTools(),
        texts: await readJson(join(docsDir, 'tools.json')),
    };
    const slugs = [...nav.pages.keys()].filter((slug) => build.written.has(slug));

    await rm(outDir, { force: true, recursive: true });
    await mkdir(outDir, { recursive: true });

    for (const language of languages) {
        await mkdir(join(outDir, language.folder), { recursive: true });
        await writeLanguage(build, language);
    }

    await writeMissing(build);
    await writeFile(join(outDir, 'robots.txt'), robotsOf(url));
    await writeFile(
        join(outDir, SITEMAP_FILE),
        sitemapOf({ slugs, languages, addressOf: addressOf(url) }),
    );

    for (const [from, to] of ASSETS) {
        await cp(join(siteDir, from), join(outDir, to), { recursive: true });
    }
}

async function main() {
    const { values } = parseArgs({ options: { out: { type: 'string' } } });
    const outDir = values.out ?? join(SITE_DIR, '../out/docs');

    await buildDocs({ outDir });
    process.stdout.write(`Documentation written to ${outDir}\n`);
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
    await main();
}
