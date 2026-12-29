import { readdir } from 'node:fs/promises';
import { join } from 'node:path';

import { beforeAll, describe, expect, it } from 'vitest';

import { SCENES } from '../../site/shots/catalog.mjs';
import { outputsOf } from '../../site/shots/outputs.mjs';
import { pagesShowing, readPages } from '../../site/shots/used-by.mjs';

const ROOT = join(import.meta.dirname, '../../..');
const FOLDERS = ['site/shots', 'site/docs/shots'];

async function picturesIn(folder) {
    const files = await readdir(join(ROOT, folder));

    return files.map((file) => `${folder}/${file}`);
}

describe('the pictures of the site', () => {
    const drawn = SCENES.flatMap(outputsOf).map((output) => output.file);
    let pictures = [];

    beforeAll(async () => {
        pictures = (await Promise.all(FOLDERS.map(picturesIn))).flat();
    });

    it('have a scene that draws each of them', () => {
        expect(pictures.filter((file) => !drawn.includes(file))).toEqual([]);
    });

    it('are all there for the scenes that draw them', () => {
        expect(drawn.filter((file) => !pictures.includes(file))).toEqual([]);
    });

    it('are all shown by some page', async () => {
        const pages = await readPages(ROOT);

        expect(pictures.filter((file) => pagesShowing(pages, file).length === 0)).toEqual([]);
    });
});
