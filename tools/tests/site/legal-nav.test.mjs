import { readdir } from 'node:fs/promises';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { LEGAL_PAGES, legalNavOf } from '../../site/legal-nav.mjs';

import { SITE_DIR, WORDS } from './support/built-site.mjs';

describe('the menu beside a page of text', () => {
    it('lists every page of text there is, and none that is not', async () => {
        const files = await readdir(join(SITE_DIR, 'pages', 'en'));

        expect([...LEGAL_PAGES].map((page) => `${page}.html`).sort()).toEqual(files.sort());
    });

    it.each(Object.keys(WORDS))('names each one in %s, and marks the one it stands by', (code) => {
        const { footer } = WORDS[code];
        const nav = legalNavOf('signing', footer);

        for (const page of LEGAL_PAGES) {
            expect(nav).toContain(`>${footer[page]}</a>`);
        }

        expect(nav.match(/aria-current="page"/gu)).toHaveLength(1);
        expect(nav).toContain('<a href="signing.html" aria-current="page">');
    });
});
