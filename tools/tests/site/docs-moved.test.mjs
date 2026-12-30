import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
    BUNDLE_FORMAT,
    PUBLISHED_CONTRACT_REVISIONS,
} from '../../../packages/schema/src/bundle/bundle-format.ts';
import { buildSite, SITE_URL } from '../../site/build-site.mjs';
import { DOCS_MOVED, DOCS_URL, MOVED } from '../../site/moved.mjs';

import { addressesOf, CODES, exists } from './support/built-site.mjs';
import { buildDocsInTemp, documentOf, writtenPagesOf } from './support/docs-site.mjs';
import { pageIn } from './support/search-site.mjs';

const LATEST = PUBLISHED_CONTRACT_REVISIONS.at(-1);
const REVISION_URL = `${SITE_URL}schemas/workspace/${LATEST}/`;
const FORMAT_PAGE = 'reference/workspace-file.html';

let landing = '';
let docs = '';

beforeAll(async () => {
    landing = await mkdtemp(join(tmpdir(), 'mandor-site-'));
    await buildSite({ outDir: landing, releases: [] });
    docs = await buildDocsInTemp();
});

afterAll(async () => {
    await Promise.all(
        [landing, docs].map((folder) =>
            rm(folder, { force: true, recursive: true, maxRetries: 10 }),
        ),
    );
});

/** Whether an address of the documentation is a page its build writes. */
async function isPage(address) {
    const path = address.slice(DOCS_URL.length).split('#')[0];
    const file = path === '' || path.endsWith('/') ? `${path}index.html` : path;

    return address.startsWith(DOCS_URL) && (await exists(join(docs, file)));
}

async function readLanding(code, name) {
    return readFile(join(landing, pageIn(code, name)), 'utf8');
}

describe.each(CODES)('the addresses the documentation replaced, in %s', (code) => {
    it.each(Object.keys(MOVED))('sends %s on to a page the documentation has', async (slug) => {
        const page = await documentOf(landing, pageIn(code, `${slug}.html`));
        const refresh = page.querySelector('meta[http-equiv="refresh"]').getAttribute('content');
        const address = refresh.slice(refresh.indexOf('url=') + 'url='.length);

        expect(page.querySelector('link[rel="canonical"]').getAttribute('href')).toBe(address);
        expect(page.querySelector('a').getAttribute('href')).toBe(address);
        expect(await isPage(address)).toBe(true);
    });

    it.each(['index.html', 'licenses.html', 'privacy.html'])(
        'links from %s only to pages the documentation has',
        async (name) => {
            const links = addressesOf(await readLanding(code, name))
                .map(({ url }) => url)
                .filter((url) => url.startsWith(DOCS_URL));
            const missing = [];

            for (const url of links) {
                missing.push(...((await isPage(url)) ? [] : [url]));
            }

            expect(links.length).toBeGreaterThan(0);
            expect(missing).toEqual([]);
        },
    );

    /** Who looks for the format starts at the home or ends at the foot of whatever page they read. */
    it('links the page of the workspace file from the home and from the foot', async () => {
        const [body, foot] = (await readLanding(code, 'index.html')).split('<footer');
        const href = `href="${DOCS_URL}${pageIn(code, FORMAT_PAGE)}"`;

        expect(body).toContain(href);
        expect(foot).toContain(href);
    });
});

describe.each(CODES)('the pages the documentation reorganized, in %s', (code) => {
    it.each(Object.entries(DOCS_MOVED))('sends %s on to %s', async (slug, target) => {
        const page = await documentOf(docs, pageIn(code, `${slug}.html`));
        const refresh = page.querySelector('meta[http-equiv="refresh"]').getAttribute('content');
        const address = refresh.slice(refresh.indexOf('url=') + 'url='.length);
        const [file, fragment] = target.split('#');
        const found = await documentOf(docs, pageIn(code, file));

        expect(address).toBe(`${DOCS_URL}${pageIn(code, target)}`);
        expect(page.querySelector('a').getAttribute('href')).toBe(address);
        expect(fragment === undefined || found.getElementById(fragment) !== null).toBe(true);
        expect(await writtenPagesOf(docs)).not.toContain(pageIn(code, `${slug}.html`));
    });
});

describe.each(CODES)('the page of the workspace file format, in %s', (code) => {
    async function format() {
        return documentOf(docs, pageIn(code, FORMAT_PAGE));
    }

    it('names the schema of the newest published revision and the files beside it', async () => {
        const page = await format();
        const links = [...page.querySelectorAll('article a')].map((link) => link.href);

        expect(links).toEqual(
            expect.arrayContaining([
                `${REVISION_URL}workspace.schema.json`,
                `${REVISION_URL}examples/request.mandor.yaml`,
                `${REVISION_URL}examples/realtime.mandor.yaml`,
                `${REVISION_URL}conformance/cases.json`,
            ]),
        );
        expect(page.querySelector('article').textContent).toContain(
            `# yaml-language-server: $schema=${REVISION_URL}workspace.schema.json`,
        );
    });

    it('says which dialect of regular expression the patterns of the schema are', async () => {
        const article = (await format()).querySelector('article');
        const codes = [...article.querySelectorAll('code')].map((code) => code.textContent);

        expect(article.textContent).toContain('ECMA-262');
        expect(codes).toEqual(expect.arrayContaining(['u', '\\p{Ll}']));
    });

    it('shows a file of the format the apps write', async () => {
        const article = (await format()).querySelector('article');

        expect(article.textContent).toContain(`formatVersion: ${BUNDLE_FORMAT}`);
    });

    it('says which license the contract is published under, without calling it a standard', async () => {
        const { textContent } = (await format()).querySelector('article');

        expect(textContent).toContain('Apache License 2.0');
        expect(textContent).toContain('AGPL-3.0-only');
        expect(textContent).not.toMatch(/\bstandard\b|\bestándar\b/iu);
    });
});
