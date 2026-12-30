import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import { languagesOf } from './languages.mjs';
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
 * The pages of the documentation that another one replaced, each with the place that holds what
 * it said. A link to one of them was written somewhere nobody can change: it keeps working.
 */
export const DOCS_MOVED = {
    'start/update': 'start/install.html#updates',
    'start/from-postman': 'start/migrate.html',
    'start/from-insomnia': 'start/migrate.html',
    'start/from-bruno': 'start/migrate.html',
    'request/params-headers-body': 'request/send.html',
    'request/copy-as-code': 'request/send.html#code',
    'request/cookies': 'request/network.html#cookies',
    'realtime/websocket': 'realtime/connections.html',
    'realtime/socketio': 'realtime/connections.html',
    'realtime/graphql-ws': 'realtime/connections.html',
    'realtime/message-schema': 'realtime/messages.html',
    'apps/workspaces': 'apps/origins.html#workspaces',
    'apps/inherited-auth': 'request/auth.html#inherit',
    'apps/import': 'apps/import-export.html#import',
    'apps/export': 'apps/import-export.html#export',
    'apps/search-tabs-keys': 'apps/settings.html#search',
    'cli/addresses': 'cli/introduction.html',
    'cli/init': 'reference/cli.html#init',
    'cli/send': 'reference/cli.html#send',
    'cli/curl': 'reference/cli.html#curl',
    'cli/ls': 'reference/cli.html#ls',
    'cli/import': 'reference/cli.html#import',
    'cli/export': 'reference/cli.html#export',
    'cli/validate': 'reference/cli.html#validate',
    'cli/schema': 'reference/cli.html#schema',
    'cli/tool': 'reference/cli.html#tool',
    'cli/run-options': 'reference/cli.html#run',
    'cli/variables': 'cli/run.html#values',
    'cli/run-reports': 'cli/run.html#reports',
    'cli/tests-contract': 'cli/run.html#contract',
    'cli/json-output': 'cli/run.html#reports',
    'cli/exit-codes': 'cli/run.html#exit-codes',
    'cli/mcp': 'mcp/overview.html',
    'mcp/install': 'mcp/overview.html#claude-code',
    'mcp/skill': 'mcp/overview.html#skill',
    'mcp/secrets': 'mcp/permissions.html#secrets',
    'mcp/first-http-project': 'mcp/build-api.html',
    'mcp/first-realtime-project': 'mcp/build-api.html',
    'mcp/workspaces': 'reference/tools.html#workspaces',
    'mcp/collections': 'reference/tools.html#tree',
    'mcp/requests': 'reference/tools.html#requests',
    'mcp/graphql': 'reference/tools.html#requests',
    'mcp/examples': 'reference/tools.html#examples',
    'mcp/environments': 'reference/tools.html#environments',
    'mcp/docs': 'reference/tools.html#docs',
    'mcp/models': 'reference/tools.html#models',
    'mcp/connections': 'reference/tools.html#realtime',
    'mcp/send-and-test': 'reference/tools.html#send',
    'mcp/verdict': 'reference/tools.html#send',
    'mcp/import-export': 'reference/tools.html#documents',
    'reference/files-on-disk': 'apps/origins.html#files',
    'reference/limits': 'reference/troubleshooting.html#limits',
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

/** The languages the site had when its pages moved: in any other, no old address exists. */
export const MOVED_IN = ['en', 'es'];

/**
 * Writes the pages of one language that lead to where the documentation has them now: those of
 * the landing, or with `moved` and `url` those of another site that reorganized its own.
 */
export async function writeMoved({ outDir, language, words, moved = MOVED, url = DOCS_URL }) {
    if (!MOVED_IN.includes(language.code)) {
        return;
    }

    for (const [slug, page] of Object.entries(moved)) {
        const address = `${url}${language.folder}${page}`;
        const html = movedPageOf({ lang: language.code, dir: language.dir, words, address });
        const file = join(outDir, language.folder, `${slug}.html`);

        await mkdir(dirname(file), { recursive: true });
        await writeFile(file, html);
    }
}

/** Writes, in every language, the pages of the documentation that lead to those replacing them. */
export async function writeDocsMoved({ siteDir, outDir, url }) {
    const words = JSON.parse(await readFile(join(siteDir, 'i18n.json'), 'utf8'));

    for (const language of languagesOf(words)) {
        const { moved } = words[language.code];

        await writeMoved({ outDir, language, words: moved, moved: DOCS_MOVED, url });
    }
}
