import { readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { CODES, pagesOf, SITE_DIR } from './support/built-site.mjs';
import { buildDocsInTemp, docsPagesOf, documentOf } from './support/docs-site.mjs';
import { pageIn } from './support/search-site.mjs';

/** What a block of code may be written in. */
const LANGUAGES = /^language-(?:bash|graphql|json|javascript|python|yaml|http|xml)$/u;

let outDir;

beforeAll(async () => {
    outDir = await buildDocsInTemp();
});

afterAll(async () => {
    await rm(outDir, { force: true, recursive: true, maxRetries: 10 });
});

async function everyDocument() {
    const pages = (await pagesOf(outDir)).filter((page) => page !== '404.html');

    return Promise.all(pages.map(async (page) => [page, await documentOf(outDir, page)]));
}

/** The colours a block of `docs.css` declares, by their name. */
function coloursIn(css) {
    const found = css.matchAll(/--(?<name>[a-z0-9-]+):\s*(?<value>#[0-9a-f]{6});/giu);

    return new Map([...found].map(({ groups }) => [groups.name, groups.value]));
}

function luminanceOf(hex) {
    const [red, green, blue] = [1, 3, 5].map((at) => {
        const part = Number.parseInt(hex.slice(at, at + 2), 16) / 255;

        return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
    });

    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrastOf(first, second) {
    const [light, dark] = [luminanceOf(first), luminanceOf(second)].sort((a, b) => b - a);

    return (light + 0.05) / (dark + 0.05);
}

describe('the code of the documentation', () => {
    it('is coloured where it is typed, when the site is built', async () => {
        let blocks = 0;

        for (const [page, document] of await everyDocument()) {
            for (const code of document.querySelectorAll('pre:not(.output) code')) {
                blocks += 1;
                expect(code.className, `${page}: ${code.textContent}`).toMatch(LANGUAGES);
                expect(code.textContent, page).not.toMatch(/&(?:lt|gt|amp|quot);/u);
            }
        }

        const run = await documentOf(outDir, 'cli/run.html');

        expect(blocks).toBeGreaterThan(0);
        expect(run.querySelector('pre .hljs-string')).not.toBeNull();
        expect(run.querySelector('pre .hljs-attr').textContent).toMatch(/^-/u);
    });

    it('reads each of its colours at 4.5 to 1, in light and in dark', async () => {
        const css = await readFile(join(SITE_DIR, 'docs/docs.css'), 'utf8');
        const [light, dark] = css.split('@media (prefers-color-scheme: dark)').map(coloursIn);
        const names = [...light.keys()].filter((name) => name.startsWith('code-'));

        expect(names.length).toBeGreaterThan(3);

        const dimmed = [
            ['light', light],
            ['dark', new Map([...light, ...dark])],
        ].flatMap(([scheme, colours]) =>
            names.flatMap((name) =>
                ['ground', 'ground-2']
                    .filter((ground) => contrastOf(colours.get(name), colours.get(ground)) < 4.5)
                    .map((ground) => `${scheme} ${name} on ${ground}`),
            ),
        );

        expect(dimmed).toEqual([]);
    });

    it('breaks no inline code after one of its hyphens', async () => {
        const document = await documentOf(outDir, 'mcp/send-and-test.html');
        const words = [...document.querySelectorAll('p code .word')];

        expect(words.map((word) => word.textContent)).toContain('--permission');
    });
});

describe('what the build does to a page', () => {
    it('keeps the cells of a table apart in what the search shows', async () => {
        const entries = JSON.parse(await readFile(join(outDir, 'search.json'), 'utf8'));
        const codes = entries.find(({ u }) => u === 'cli/run-reports.html#exit-codes');

        expect(codes.x).toContain('Code · When');
        expect(codes.x).toContain(' | 0 · ');
    });

    it.each(CODES)('opens each screenshot at full size in %s, in either scheme', async (code) => {
        let figures = 0;

        for (const page of await docsPagesOf(outDir, code)) {
            const document = await documentOf(outDir, pageIn(code, page));

            for (const figure of document.querySelectorAll('figure.shot')) {
                const light = figure.querySelector('a.full.for-light');
                const dark = figure.querySelector('a.full.for-dark');

                figures += 1;
                expect(light.getAttribute('href')).toBe(
                    figure.querySelector('img').getAttribute('src'),
                );
                expect(dark.getAttribute('href')).toBe(
                    figure.querySelector('source').getAttribute('srcset'),
                );
                expect(light.getAttribute('aria-label')).toBeTruthy();
            }
        }

        expect(figures).toBeGreaterThan(0);
    });
});
