import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { JSDOM } from 'jsdom';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import { SITE_DIR } from './support/built-site.mjs';

const WEB = 'https://usemandor.com';
const DOCS = 'https://docs.usemandor.com';

let script = '';
let opened = [];

beforeAll(async () => {
    script = await readFile(join(SITE_DIR, 'language.js'), 'utf8');
});

afterEach(() => {
    for (const { window } of opened) {
        window.close();
    }

    opened = [];
});

/** The head and the menu of a page that is in those languages, English at the root. */
function pageOf(address, { lang, written }) {
    const { origin, pathname } = new URL(address);
    const slug = lang === 'en' ? pathname : pathname.slice(`/${lang}`.length);
    const hrefOf = (code) => `${origin}${code === 'en' ? '' : `/${code}`}${slug}`;
    const links = [...written.map((code) => [code, hrefOf(code)]), ['x-default', hrefOf('en')]];
    const head = links.map(
        ([code, href]) => `<link rel="alternate" hreflang="${code}" href="${href}">`,
    );
    const menu = written.map((code) => `<a href="${hrefOf(code)}" hreflang="${code}">${code}</a>`);

    return `<!doctype html><html lang="${lang}"><head>${head.join('')}</head><body><nav id="languages">${menu.join('')}</nav></body></html>`;
}

/** Somebody opens a page of the site: from where, what their browser speaks and what it kept. */
function visit(address, { from, reads, kept, lang = 'en', written = ['en', 'es', 'pt', 'zh'] }) {
    const page = new JSDOM(pageOf(address, { lang, written }), {
        url: address,
        referrer: from,
        runScripts: 'outside-only',
    });
    const { document, localStorage } = page.window;
    const { hash, hostname, search } = new URL(address);
    const sentTo = [];
    const location = { hash, hostname, search, replace: (to) => sentTo.push(to) };

    opened.push(page);

    if (kept !== undefined) {
        localStorage.setItem('mandor-language', kept);
    }

    // The window of the test does not navigate: the script gets an address that writes it down.
    page.window.eval(`(function (location, navigator) {${script}\n})`)(location, {
        languages: reads,
    });
    document.dispatchEvent(new page.window.Event('DOMContentLoaded'));

    return { document, kept: () => localStorage.getItem('mandor-language'), sentTo };
}

describe('the language the site opens in', () => {
    it('is the one of the browser, on the same page and at the same place', () => {
        const { sentTo } = visit(`${DOCS}/cli/run.html?from=mail#exit-codes`, {
            reads: ['es-PE', 'en-US'],
        });

        expect(sentTo).toEqual(['/es/cli/run.html?from=mail#exit-codes']);
    });

    it('is the first the person reads that the site has', () => {
        expect(visit(`${WEB}/`, { reads: ['nl', 'pt-PT', 'es'] }).sentTo).toEqual(['/pt/']);
    });

    it('is English for who reads it, or reads none of the languages of the site', () => {
        expect(visit(`${WEB}/`, { reads: ['en-GB', 'es'] }).sentTo).toEqual([]);
        expect(visit(`${WEB}/`, { reads: ['nl-NL', 'sv'] }).sentTo).toEqual([]);
    });

    it('is the one of the link, when the link names a language', () => {
        expect(visit(`${WEB}/es/`, { lang: 'es', reads: ['pt-BR'] }).sentTo).toEqual([]);
    });

    it('is the one picked in the menu before any other, English too', () => {
        expect(visit(`${WEB}/`, { kept: 'zh', reads: ['es'] }).sentTo).toEqual(['/zh/']);
        expect(visit(`${WEB}/`, { kept: 'en', reads: ['es'] }).sentTo).toEqual([]);
    });

    it('stays as it is while the person walks the web and its documentation', () => {
        const reads = ['es'];

        expect(visit(`${DOCS}/`, { from: `${WEB}/`, reads }).sentTo).toEqual([]);
        expect(visit(`${WEB}/`, { from: `${DOCS}/cli/run.html`, reads }).sentTo).toEqual([]);
        expect(visit(`${WEB}/`, { from: 'https://github.com/', reads }).sentTo).toEqual(['/es/']);
    });

    it('stays in English on a page that is not in the language of the person', () => {
        const written = ['en', 'es'];

        expect(visit(`${WEB}/privacy.html`, { reads: ['zh-CN'], written }).sentTo).toEqual([]);
    });

    it('is kept when it is picked in the menu', () => {
        const page = visit(`${WEB}/`, { reads: ['en'] });

        page.document
            .querySelector('a[hreflang="pt"]')
            .dispatchEvent(new page.document.defaultView.Event('click'));

        expect(page.kept()).toBe('pt');
    });
});
