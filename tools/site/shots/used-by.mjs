// Which pages show which picture of the site.
import { readdir, readFile } from 'node:fs/promises';
import { basename, join } from 'node:path';

import { shotsMarkup } from '../pictures.mjs';
import { LANGUAGES } from './outputs.mjs';

const HOME = 'site/home.html';
const READMES = ['README.md', 'README.es.md'];

/** The home page names its pictures by scene: what it shows in every language, as it is built. */
function homeShots() {
    return LANGUAGES.flatMap((code) =>
        Object.values(shotsMarkup({ code, root: '', words: {} })),
    ).join('');
}

/** Every page of the site and both READMEs, with their text. */
export async function readPages(root) {
    const files = await readdir(join(root, 'site'), { recursive: true });
    const pages = files
        .filter((file) => file.endsWith('.html'))
        .map((file) => `site/${file.replaceAll('\\', '/')}`);

    const read = await Promise.all(
        [...pages.sort(), ...READMES].map(async (page) => ({
            page,
            text: await readFile(join(root, page), 'utf8'),
        })),
    );

    return read.map(({ page, text }) => ({
        page,
        text: page === HOME ? `${text}${homeShots()}` : text,
    }));
}

/** A page names a picture by its file after `shots/`, whatever stands before it. */
export function pagesShowing(pages, file) {
    const shown = `shots/${basename(file)}`;

    return pages.filter(({ text }) => text.includes(shown)).map(({ page }) => page);
}
