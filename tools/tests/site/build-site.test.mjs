import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { buildSite, SITE_URL } from '../../site/build-site.mjs';
import { escapeHtml } from '../../site/page-source.mjs';

import {
    addressesOf,
    brokenOf,
    CODES,
    exists,
    landingPagesOf,
    SITE_DIR,
    WORDS,
} from './support/built-site.mjs';
import { codesOf, languageOf, pageIn } from './support/search-site.mjs';

const BASE = 'https://github.com/usemandor/mandor/releases/download';

/** A release as the API lists it, with an installer per system and its checksums. */
function release(tag) {
    const [app = '', version = ''] = tag.split('-v');
    const product = `Mandor-${app === 'request' ? 'Request' : 'Realtime'}-${version}`;
    const names = [
        `${product}-win-x64.exe`,
        `${product}-mac-arm64.dmg`,
        `${product}-linux-x86_64.AppImage`,
        'SHA256SUMS',
        `${product}-THIRD-PARTY-NOTICES.txt`,
    ];

    return {
        tag_name: tag,
        draft: false,
        prerelease: tag.includes('-beta.'),
        html_url: `https://github.com/usemandor/mandor/releases/tag/${tag}`,
        assets: names.map((name) => ({
            name,
            size: 98_765_432,
            browser_download_url: `${BASE}/${tag}/${name}`,
        })),
    };
}

describe('the built site', () => {
    let outDir = '';
    let pages = [];

    beforeAll(async () => {
        outDir = await mkdtemp(join(tmpdir(), 'mandor-site-'));
        await buildSite({
            outDir,
            releases: [
                release('request-v0.1.0'),
                release('request-v0.2.0-beta.1'),
                release('realtime-v0.1.0-beta.2'),
                release('realtime-v0.1.0'),
            ],
        });
        pages = await landingPagesOf(outDir);
    });

    afterAll(async () => {
        await rm(outDir, { recursive: true, maxRetries: 10, force: true });
    });

    it('has a home page in every language of the apps, and the 404 page', async () => {
        const languages = await readdir(join(SITE_DIR, '../packages/i18n/src/lang'));

        expect(CODES.slice(0, 2)).toEqual(['en', 'es']);
        expect([...CODES].sort()).toEqual(languages.sort());

        for (const code of CODES) {
            expect(pages).toContain(pageIn(code, 'index.html'));
        }

        expect(pages).toContain('404.html');
    });

    it('has every page of text in each language that has one', () => {
        const first = pages.filter((page) => !page.includes('/') && page !== '404.html');

        expect(first.length).toBeGreaterThan(5);

        for (const code of CODES.slice(1)) {
            const own = pages.filter((page) => page.startsWith(`${code.toLowerCase()}/`));

            if (own.length > 1) {
                expect(own).toEqual(first.map((page) => pageIn(code, page)));
            }
        }
    });

    it('names every page in each language it is in and offers those in one menu', async () => {
        for (const page of pages) {
            const html = await readFile(join(outDir, page), 'utf8');

            for (const code of codesOf(pages, page)) {
                expect(html, page).toMatch(
                    new RegExp(`<a href="[^"]*" hreflang="${code}" lang="${code}" `, 'u'),
                );
            }

            expect(html.match(/ aria-current="true"/gu), page).toHaveLength(1);
        }
    });

    it('names every page that is found in each language it is in, and the first one as the default', async () => {
        const found = pages.filter((page) => page !== '404.html');

        for (const page of found) {
            const html = await readFile(join(outDir, page), 'utf8');
            const named = [...html.matchAll(/<link rel="alternate" hreflang="([^"]+)" /gu)];

            expect(
                named.map(([, code]) => code),
                page,
            ).toEqual([...codesOf(pages, page), 'x-default']);
        }
    });

    it('leads a language with no pages of text to the ones of the first', async () => {
        for (const code of CODES.slice(1)) {
            const html = await readFile(join(outDir, pageIn(code, 'index.html')), 'utf8');
            const own = pages.includes(pageIn(code, 'privacy.html'));

            expect(html, code).toContain(`<a href="${own ? '' : '../'}privacy.html">`);
        }
    });

    /** What a menu keeps in the browser is said in the menu, before anybody picks. */
    it('says in the menus of theme and language that the browser remembers the choice', async () => {
        for (const code of CODES) {
            const html = await readFile(join(outDir, pageIn(code, 'index.html')), 'utf8');
            const { remembered } = WORDS[code].theme;

            expect(html.split(`<p>${escapeHtml(remembered)}</p>`), code).toHaveLength(3);
        }
    });

    /** The program that signs open source for free asks for it next to the downloads. */
    it('names the code signing policy next to the downloads, in every language', async () => {
        for (const code of CODES) {
            const html = await readFile(join(outDir, pageIn(code, 'index.html')), 'utf8');
            const own = pages.includes(pageIn(code, 'signing.html'));
            const [, downloads] = html.split('id="download"');

            expect(downloads.split('</section>')[0], code).toContain(
                `href="${own ? '' : '../'}signing.html"`,
            );
        }
    });

    it('shows the pictures of the app in the language of the page, in both themes', async () => {
        for (const code of CODES) {
            const html = await readFile(join(outDir, pageIn(code, 'index.html')), 'utf8');

            for (const scene of ['request', 'realtime', 'components', 'docs']) {
                expect(html).toContain(`shots/${scene}-${code}-light-2560.webp`);
                expect(html).toContain(`shots/${scene}-${code}-dark-2560.webp`);
            }
        }
    });

    it('leads every address of the site to a file and id it has, and loads nothing from outside', async () => {
        const broken = await Promise.all(pages.map((page) => brokenOf(outDir, page)));

        expect(broken.flat()).toEqual([]);
    });

    it('writes each page in its language, under the policy, with one title and no gap left', async () => {
        for (const page of pages) {
            const html = await readFile(join(outDir, page), 'utf8');
            const code = languageOf(page);

            expect(html, page).toContain(`<html lang="${code}" dir="${WORDS[code].language.dir}">`);
            expect(html, page).toContain(`http-equiv="Content-Security-Policy"`);
            expect(html, page).toContain(`script-src 'self'`);
            expect(html.match(/<h1[\s>]/gu), page).toHaveLength(1);
            expect(html, page).not.toContain('{{');
            expect(html, page).not.toMatch(/\sstyle="/u);
            expect(html, page).not.toMatch(
                /<script\b(?![^>]*(?:type="application\/ld\+json"|src="[^"]*(?:language|theme)\.js"))/u,
            );
        }
    });

    it('shows a card of each page where a link to it is shared, with an image the site carries', async () => {
        for (const page of pages) {
            const html = await readFile(join(outDir, page), 'utf8');
            const canonical = /<link rel="canonical" href="([^"]+)"/u.exec(html)?.[1];

            // The 404 page has no address of its own to share.
            if (page !== '404.html') {
                expect(html, page).toContain(`<meta property="og:url" content="${canonical}" />`);
            }

            expect(html, page).toContain(
                `<meta property="og:image" content="${SITE_URL}shots/card.png" />`,
            );
            expect(html, page).toContain(
                '<meta name="twitter:card" content="summary_large_image" />',
            );
        }

        expect(await exists(join(outDir, 'shots/card.png'))).toBe(true);
    });

    it('starts every address of the 404 page at the root, since it is served from any depth', async () => {
        const html = await readFile(join(outDir, '404.html'), 'utf8');
        const relative = addressesOf(html).filter(({ url }) => !/^(?:\/|https:|#)/u.test(url));

        expect(relative).toEqual([]);
    });

    it('offers the installers of the newest release of each app, with its checksums and source', async () => {
        const html = await readFile(join(outDir, 'index.html'), 'utf8');
        const request = `${BASE}/request-v0.2.0-beta.1`;

        expect(html).toContain('class="downloads"');
        expect(html).toContain(`${request}/Mandor-Request-0.2.0-beta.1-win-x64.exe`);
        expect(html).toContain(`${request}/SHA256SUMS`);
        expect(html).toContain('https://github.com/usemandor/mandor/tree/request-v0.2.0-beta.1');
        expect(html).toContain(`${BASE}/realtime-v0.1.0/Mandor-Realtime-0.1.0-mac-arm64.dmg`);
        expect(html).not.toContain('request-v0.1.0/');
        expect(html).not.toContain('realtime-v0.1.0-beta.2');
    });

    it('names in the examples of the docs the files of the newest release', async () => {
        for (const page of ['licenses.html', 'es/licenses.html']) {
            const html = await readFile(join(outDir, page), 'utf8');

            expect(html, page).toContain('Mandor-Request-0.2.0-beta.1-');
            expect(html, page).not.toContain('Mandor-Request-0.1.0-');
        }
    });

    it('carries the icons of both apps, the font and its license', async () => {
        for (const file of [
            'icons/request.png',
            'icons/realtime.png',
            'fonts/inter.woff2',
            'fonts/OFL.txt',
        ]) {
            expect(await exists(join(outDir, file)), file).toBe(true);
        }
    });
});

describe('a site with nothing released', () => {
    it('leads each app to where its releases will be', async () => {
        const outDir = await mkdtemp(join(tmpdir(), 'mandor-site-'));

        try {
            await buildSite({ outDir, releases: [] });
            const html = await readFile(join(outDir, 'es/index.html'), 'utf8');

            expect(html).toContain('releases?q=request-v&amp;expanded=true');
            expect(html).toContain('releases?q=realtime-v&amp;expanded=true');
        } finally {
            await rm(outDir, { recursive: true, maxRetries: 10, force: true });
        }
    });
});
