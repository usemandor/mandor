import { cp, mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { JSDOM } from 'jsdom';

import * as catalog from '../../../../apps/cli/src/tool/tool-catalog.ts';
import { buildDocs } from '../../../site/build-docs.mjs';
import { toolsOf } from '../../../site/docs-tools.mjs';
import { DOCS_MOVED } from '../../../site/moved.mjs';

import { CODES, pagesOf, SITE_DIR } from './built-site.mjs';

let tools;

/**
 * The tools as the runner of the tests loads them, read once: what it transformed for one file
 * it has for the next, where the loader of the site build would transform the server again.
 */
function readTools() {
    tools ??= toolsOf(catalog);

    return tools;
}

/** A build of the documentation into a folder of its own, which the caller removes. */
export async function buildDocsInTemp(options = {}) {
    const outDir = await mkdtemp(join(tmpdir(), 'mandor-docs-'));

    await buildDocs({ readTools, ...options, outDir });

    return outDir;
}

/** A built page as a browser parses it. */
export async function documentOf(outDir, page) {
    return new JSDOM(await readFile(join(outDir, page), 'utf8')).window.document;
}

/** Whether a built page only leads to another one, in whatever language it is. */
function isMoved(page) {
    const folders = CODES.slice(1).map((code) => `${code.toLowerCase()}/`);
    const folder = folders.find((each) => page.startsWith(each)) ?? '';

    return Object.hasOwn(DOCS_MOVED, page.slice(folder.length, -'.html'.length));
}

/** The pages of the documentation that say something: not the 404 nor those that send on. */
export async function writtenPagesOf(outDir) {
    return (await pagesOf(outDir)).filter((page) => page !== '404.html' && !isMoved(page));
}

/** The pages of one language, by their address from the folder of that language. */
export async function docsPagesOf(outDir, code) {
    const pages = await writtenPagesOf(outDir);
    const folders = CODES.slice(1).map((each) => `${each.toLowerCase()}/`);

    if (code === CODES[0]) {
        return pages.filter((page) => !folders.some((folder) => page.startsWith(folder)));
    }

    const folder = `${code.toLowerCase()}/`;

    return pages.filter((page) => page.startsWith(folder)).map((page) => page.slice(folder.length));
}

/** A copy of what the documentation is built from, for a test to break. */
export async function copyOfSources() {
    const siteDir = await mkdtemp(join(tmpdir(), 'mandor-docs-source-'));

    for (const part of [
        'i18n.json',
        'language.js',
        'theme.js',
        'fonts',
        'brand',
        'glyphs',
        'docs',
    ]) {
        await cp(join(SITE_DIR, part), join(siteDir, part), { recursive: true });
    }

    return siteDir;
}
