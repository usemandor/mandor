import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { JSDOM } from 'jsdom';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import { SITE_DIR } from './support/built-site.mjs';

const MENU = `<button data-theme-menu hidden></button>
    ${['system', 'light', 'dark'].map((value) => `<input type="radio" name="theme" value="${value}">`).join('')}`;

let script = '';
let opened = [];

beforeAll(async () => {
    script = await readFile(join(SITE_DIR, 'theme.js'), 'utf8');
});

afterEach(() => {
    for (const { window } of opened) {
        window.close();
    }

    opened = [];
});

/** A page of the site as a browser opens it, with what an earlier visit kept. */
function open(kept) {
    const page = new JSDOM(`<!doctype html><html><head></head><body>${MENU}</body></html>`, {
        url: 'https://example.test/',
        runScripts: 'outside-only',
    });
    const { document, localStorage } = page.window;

    opened.push(page);

    if (kept !== undefined) {
        localStorage.setItem('mandor-theme', kept);
    }

    page.window.eval(script);

    const painted = document.documentElement.dataset.theme;

    document.dispatchEvent(new page.window.Event('DOMContentLoaded'));

    return {
        painted,
        document,
        kept: () => localStorage.getItem('mandor-theme'),
        pick(value) {
            document.querySelector(`input[value="${value}"]`).click();
        },
    };
}

describe('the theme of the site', () => {
    it('follows the system until a person picks one, and offers the menu', () => {
        const { document, painted } = open();

        expect(painted).toBeUndefined();
        expect(document.querySelector('[data-theme-menu]').hidden).toBe(false);
        expect(document.querySelector('input:checked').value).toBe('system');
    });

    it('shows the picked theme at once and keeps it', () => {
        const page = open();

        page.pick('dark');

        expect(page.document.documentElement.dataset.theme).toBe('dark');
        expect(page.kept()).toBe('dark');
    });

    it('shows a kept theme before the page is painted', () => {
        const { document, painted } = open('light');

        expect(painted).toBe('light');
        expect(document.querySelector('input:checked').value).toBe('light');
    });

    it('goes back to the system and forgets what it kept', () => {
        const page = open('dark');

        page.pick('system');

        expect(page.document.documentElement.dataset.theme).toBeUndefined();
        expect(page.kept()).toBeNull();
    });

    it('takes nothing it does not know from what was kept', () => {
        expect(open('neon').painted).toBeUndefined();
    });
});
