import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { escapeHtml } from './page-source.mjs';

/** Where the documentation is served, at its own domain. */
export const DOCS_URL = 'https://docs.usemandor.com/';

/**
 * The published addresses of the landing that the documentation replaced, each with the page that
 * holds it now. Each one keeps leading there, since it is written in places nobody can change.
 */
export const MOVED = {
    docs: '',
    'request-guide': 'start/request.html',
    'realtime-guide': 'start/realtime.html',
    'cli-guide': 'cli/introduction.html',
    install: 'start/install.html',
    'open-format': 'reference/workspace-file.html',
};

/**
 * A page that only sends on: GitHub Pages has no redirect of its own, so it asks the browser to
 * open the new address at once, names it as the canonical one and links it for who does not.
 */
function movedPageOf({ lang, dir, words, address }) {
    const href = escapeHtml(address);

    return `<!doctype html>
<html lang="${lang}" dir="${dir}">
    <head>
        <meta charset="utf-8" />
        <meta http-equiv="Content-Security-Policy" content="default-src 'none'; base-uri 'none'" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="color-scheme" content="light dark" />
        <meta http-equiv="refresh" content="0; url=${href}" />
        <link rel="canonical" href="${href}" />
        <title>${escapeHtml(words.title)}</title>
    </head>
    <body>
        <p><a href="${href}">${escapeHtml(words.link)}</a></p>
    </body>
</html>
`;
}

/** Writes the pages of one language that lead to where the documentation has them now. */
export async function writeMoved({ outDir, language, words }) {
    for (const [slug, page] of Object.entries(MOVED)) {
        const address = `${DOCS_URL}${language.folder}${page}`;
        const html = movedPageOf({ lang: language.code, dir: language.dir, words, address });

        await writeFile(join(outDir, language.folder, `${slug}.html`), html);
    }
}
