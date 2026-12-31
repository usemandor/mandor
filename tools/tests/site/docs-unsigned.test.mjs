import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { JSDOM } from 'jsdom';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import { SITE_DIR } from './support/built-site.mjs';

const NOTICE = `<main id="main" tabindex="-1">
    <aside class="unsigned"><button type="button" hidden></button></aside>
</main>`;
const KEY = 'mandor-unsigned-closed';

let script = '';
let opened = [];

beforeAll(async () => {
    script = await readFile(join(SITE_DIR, 'docs/scripts/unsigned.js'), 'utf8');
});

afterEach(() => {
    for (const { window } of opened) {
        window.close();
    }

    opened = [];
});

/** A page of the documentation as a browser opens it, before and after its content is read. */
function open({ closed }) {
    const page = new JSDOM(`<!doctype html><html><head></head><body>${NOTICE}</body></html>`, {
        url: 'https://example.test/',
        runScripts: 'outside-only',
    });
    const { document, sessionStorage, localStorage } = page.window;

    opened.push(page);

    if (closed) {
        sessionStorage.setItem(KEY, '');
    }

    page.window.eval(script);

    const painted = document.documentElement.dataset.unsigned;

    document.dispatchEvent(new page.window.Event('DOMContentLoaded'));

    return {
        painted,
        document,
        button: document.querySelector('.unsigned button'),
        session: () => sessionStorage.getItem(KEY),
        kept: () => localStorage.length,
    };
}

describe('the notice of the unsigned apps', () => {
    it('shows, and offers to close it', () => {
        const { painted, button } = open({ closed: false });

        expect(painted).toBeUndefined();
        expect(button.hidden).toBe(false);
    });

    it('closes for the session and keeps nothing beyond it', () => {
        const { button, document, session, kept } = open({ closed: false });

        button.click();

        expect(document.documentElement.dataset.unsigned).toBe('closed');
        expect(document.activeElement.id).toBe('main');
        expect(session()).not.toBeNull();
        expect(kept()).toBe(0);
    });

    it('stays closed from the first paint of the next page', () => {
        expect(open({ closed: true }).painted).toBe('closed');
    });
});
