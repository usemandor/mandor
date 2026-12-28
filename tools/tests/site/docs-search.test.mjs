import { readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';

import { JSDOM } from 'jsdom';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { CODES } from './support/built-site.mjs';
import { buildDocsInTemp, docsPagesOf } from './support/docs-site.mjs';
import { pageIn } from './support/search-site.mjs';

const ORIGIN = 'https://docs.usemandor.com/';

let outDir;
const opened = [];

beforeAll(async () => {
    outDir = await buildDocsInTemp();
});

afterAll(async () => {
    for (const window of opened) {
        window.close();
    }

    await rm(outDir, { force: true, recursive: true, maxRetries: 10 });
});

function read(file) {
    return readFile(join(outDir, file), 'utf8');
}

/** A built page with its own scripts run, as a browser serves it from the domain of the docs. */
async function browse(page) {
    const { window } = new JSDOM(await read(page), {
        url: `${ORIGIN}${page}`,
        runScripts: 'outside-only',
    });
    const dialog = window.HTMLDialogElement.prototype;

    // jsdom draws no dialog: opening one is setting its attribute.
    dialog.showModal = function showModal() {
        this.open = true;
    };

    dialog.close = function close() {
        this.open = false;
    };

    window.fetch = async (address) => {
        const file = new URL(address, window.location.href).pathname.slice(1);
        const text = await read(file);

        return { ok: true, json: async () => JSON.parse(text) };
    };

    for (const script of window.document.querySelectorAll('script[src]')) {
        const file = new URL(script.getAttribute('src'), window.location.href).pathname.slice(1);

        // Each one is a module, with a scope of its own: a strict block gives it that here.
        window.eval(`'use strict';{${await read(file)}}`);
    }

    opened.push(window);

    return window;
}

function press(window, target, key, more = {}) {
    const event = new window.KeyboardEvent('keydown', {
        key,
        bubbles: true,
        cancelable: true,
        ...more,
    });

    target.dispatchEvent(event);

    return event;
}

/** Opens the search of a page, writes in it and waits for what it finds. */
async function search(window, words) {
    const { document } = window;

    press(window, document.body, 'k', { ctrlKey: true });

    const input = document.querySelector('dialog.search input');

    input.value = words;
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
    await vi.waitFor(() => {
        expect(document.querySelector('dialog.search [role="status"]').textContent).not.toBe('');
    });

    return { input, options: [...document.querySelectorAll('[role="option"]')] };
}

describe('the search of the documentation', () => {
    it.each(CODES)('indexes every page in %s by the section it can open', async (code) => {
        const folder = pageIn(code, '');
        const entries = JSON.parse(await read(`${folder}search.json`));
        const files = new Set(entries.map(({ u }) => u.split('#')[0]));

        expect([...files].sort()).toEqual((await docsPagesOf(outDir, code)).sort());

        for (const { u, p, x } of entries) {
            const [file, fragment] = u.split('#');
            const html = await read(`${folder}${file}`);

            expect(p).not.toBe('');
            expect(x).not.toMatch(/<\/?(?:p|code|span|li|td)[\s>]/u);
            expect(fragment === undefined || html.includes(` id="${fragment}"`), u).toBe(true);
        }
    });

    it('offers itself only once its script runs', async () => {
        const source = new JSDOM(await read('cli/run.html')).window.document;
        const { document } = await browse('cli/run.html');

        expect(source.querySelector('[data-search-open]').hidden).toBe(true);
        expect(document.querySelector('[data-search-open]').hidden).toBe(false);
    });

    it('opens with Ctrl+K and with a slash, but not while something is being typed', async () => {
        const window = await browse('cli/run.html');
        const { document } = window;
        const dialog = document.querySelector('dialog.search');
        const field = document.body.appendChild(document.createElement('input'));

        press(window, field, '/');
        expect(dialog.open).toBe(false);

        expect(press(window, document.body, '/').defaultPrevented).toBe(true);
        expect(dialog.open).toBe(true);

        press(window, dialog.querySelector('input'), 'Escape');
        expect(dialog.open).toBe(false);

        press(window, document.body, 'k', { metaKey: true });
        expect(dialog.open).toBe(true);
    });

    it('finds words written without their accents and says in which page and section', async () => {
        const window = await browse('es/index.html');
        const { options } = await search(window, 'codigos de salida');
        const [first] = options;
        const section = [...options].find((option) =>
            option.getAttribute('href').startsWith('./cli/run-reports.html#'),
        );

        expect(first.textContent).toContain('Códigos de salida');
        expect(first.getAttribute('href')).toMatch(/^\.\/cli\/exit-codes\.html/u);
        expect(section.textContent).toContain('›');
        expect(section.textContent).toContain('Códigos de salida');
    });

    it('is walked with the arrows, wraps at its ends and follows the one chosen', async () => {
        const window = await browse('cli/run.html');
        const { input, options } = await search(window, 'run');
        const followed = [];

        window.document.addEventListener('click', (event) => {
            followed.push(event.target.closest('a').getAttribute('href'));
            event.preventDefault();
        });

        expect(options.length).toBeGreaterThan(1);
        expect(input.getAttribute('aria-activedescendant')).toBe(options[0].id);

        press(window, input, 'ArrowUp');
        expect(input.getAttribute('aria-activedescendant')).toBe(options.at(-1).id);

        press(window, input, 'ArrowDown');
        press(window, input, 'ArrowDown');
        expect(options[1].getAttribute('aria-selected')).toBe('true');

        press(window, input, 'Enter');
        expect(followed).toEqual([options[1].getAttribute('href')]);
    });

    it('marks what was searched, however it was written', async () => {
        const window = await browse('es/index.html');
        const { options } = await search(window, 'codigos salida');
        const marked = [...options[0].querySelectorAll('mark')].map((mark) => mark.textContent);

        expect(marked).toContain('Códigos');
        expect(marked).toContain('salida');
    });

    /** Enter on the button that closes is for that button, not for the result chosen. */
    it('leaves the keys of its close button to the button', async () => {
        const window = await browse('cli/run.html');
        const { options } = await search(window, 'run');
        const followed = vi.fn();

        options[0].addEventListener('click', (event) => {
            event.preventDefault();
            followed();
        });

        const close = window.document.querySelector('[data-search-close]');

        expect(press(window, close, 'Enter').defaultPrevented).toBe(false);
        expect(followed).not.toHaveBeenCalled();
    });

    it('says when nothing matches', async () => {
        const window = await browse('cli/run.html');
        const { input, options } = await search(window, 'zzzz');

        expect(options).toEqual([]);
        expect(input.getAttribute('aria-expanded')).toBe('false');
        expect(window.document.querySelector('dialog.search [role="status"]').textContent).toBe(
            'No results',
        );
    });
});

describe('the helps of a page', () => {
    it('copies the command of a block, and offers nothing to copy an output', async () => {
        const window = await browse('cli/run.html');
        const { document } = window;
        const writeText = vi.fn(async () => undefined);

        Object.defineProperty(window.navigator, 'clipboard', { value: { writeText } });

        const block = document.querySelector('pre:not(.output)').parentElement;

        // A translator of the browser leaves code as it was written.
        expect(block.getAttribute('translate')).toBe('no');

        block.querySelector('button.copy').click();
        await vi.waitFor(() => {
            expect(block.querySelector('button.copy').textContent).toBe('Copied');
        });

        expect(writeText).toHaveBeenCalledWith(block.querySelector('pre').textContent);
        expect(
            document.querySelector('pre.output').parentElement.querySelector('button'),
        ).toBeNull();
    });

    it('copies the address of a section from the link of its heading', async () => {
        const window = await browse('cli/run.html');
        const { document } = window;
        const writeText = vi.fn(async () => undefined);

        Object.defineProperty(window.navigator, 'clipboard', { value: { writeText } });

        const anchor = document.querySelector('h2#install .anchor');

        anchor.click();
        await vi.waitFor(() => {
            expect(anchor.dataset.copied).toBe('Link copied');
        });

        expect(writeText).toHaveBeenCalledWith(`${ORIGIN}cli/run.html#install`);
    });

    it('marks in the index of the page the section on screen', async () => {
        const window = await browse('cli/run.html');
        const { document } = window;
        const links = [...document.querySelectorAll('.toc a')];

        links.forEach((link, index) => {
            const heading = document.getElementById(link.hash.slice(1));

            heading.getBoundingClientRect = () => ({ top: index < 2 ? 0 : 500 });
        });
        window.dispatchEvent(new window.Event('scroll'));

        expect(links.filter((link) => link.hasAttribute('aria-current'))).toEqual([links[1]]);
        expect(links[1].getAttribute('aria-current')).toBe('location');
    });
});
