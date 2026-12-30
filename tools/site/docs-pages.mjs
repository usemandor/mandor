import { readdir } from 'node:fs/promises';
import { join } from 'node:path';

/** The pages of a language: the names of its HTML files without the extension, in order. */
async function sourcesOf(docsDir, { code }) {
    const folder = join(docsDir, 'pages', code);
    const files = await readdir(folder, { recursive: true });

    return files
        .map((file) => file.replaceAll('\\', '/'))
        .filter((file) => file.endsWith('.html'))
        .map((file) => file.slice(0, -'.html'.length))
        .sort();
}

/** The pages written, which every language has and the navigation names, or the build stops. */
export async function writtenOf(docsDir, languages, nav) {
    const sets = await Promise.all(languages.map((language) => sourcesOf(docsDir, language)));
    const written = new Set(sets.flat());

    for (const slug of written) {
        const missing = languages.filter((language, index) => !sets[index].includes(slug));

        if (missing.length > 0) {
            throw new Error(`${slug} is not written in ${missing.map(({ code }) => code).join()}.`);
        }

        if (!nav.pages.has(slug)) {
            throw new Error(`${slug} is in no group of site/docs/nav.json.`);
        }
    }

    return written;
}
