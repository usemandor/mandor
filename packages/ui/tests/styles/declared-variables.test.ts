import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { cssOf } from './theme-values.js';

const SOURCE_DIR = join(process.cwd(), 'packages', 'ui', 'src');

/** The primitive library writes these on the elements it places, so no sheet declares them. */
const LIBRARY_PREFIX = '--radix-';

async function sheets(): Promise<[string, string][]> {
    const names = await readdir(join(SOURCE_DIR, 'styles'));

    return Promise.all(
        names
            .filter((name) => name.endsWith('.css'))
            .map(async (name) => {
                const css = await cssOf(name);

                return [name, css.replaceAll(/\/\*[\s\S]*?\*\//g, '')] as [string, string];
            }),
    );
}

/** The custom properties a component of this package sets while the window runs. */
async function writtenAtRuntime(): Promise<string[]> {
    const names = await readdir(SOURCE_DIR, { recursive: true });
    const sources = await Promise.all(
        names
            .filter((name) => /\.tsx?$/.test(name))
            .map((name) => readFile(join(SOURCE_DIR, name), 'utf8')),
    );

    return sources.flatMap((source) =>
        [...source.matchAll(/setProperty\(\s*'(--[\w-]+)'/g)].map((match) => match[1] ?? ''),
    );
}

describe('the custom properties of the sheets', () => {
    /**
     * A `var()` of a name nobody declares and with no fallback paints nothing and says nothing:
     * the rule reads as written and the window draws the inherited value.
     */
    it('reads only names a sheet declares, or gives them a fallback', async () => {
        const all = await sheets();
        const declared = new Set([
            ...(await writtenAtRuntime()),
            ...all.flatMap(([, css]) =>
                [...css.matchAll(/(--[\w-]+)\s*:|@property\s+(--[\w-]+)/g)].map(
                    (match) => match[1] ?? match[2] ?? '',
                ),
            ),
        ]);
        const missing = all.flatMap(([sheet, css]) =>
            [...css.matchAll(/var\(\s*(--[\w-]+)\s*\)/g)]
                .map((match) => match[1] ?? '')
                .filter((name) => !declared.has(name) && !name.startsWith(LIBRARY_PREFIX))
                .map((name) => `${sheet} ${name}`),
        );

        expect(missing).toEqual([]);
    });
});
