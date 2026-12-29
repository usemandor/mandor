import { cp, mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { JSDOM } from 'jsdom';

import * as catalog from '../../../../apps/cli/src/tool/tool-catalog.ts';
import { buildDocs } from '../../../site/build-docs.mjs';
import { toolsOf } from '../../../site/docs-tools.mjs';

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

/** The pages of one language, by their address from the folder of that language. */
export async function docsPagesOf(outDir, code) {
    const pages = (await pagesOf(outDir)).filter((page) => page !== '404.html');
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

    for (const part of ['i18n.json', 'fonts', 'brand', 'docs']) {
        await cp(join(SITE_DIR, part), join(siteDir, part), { recursive: true });
    }

    return siteDir;
}
