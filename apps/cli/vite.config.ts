import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vite';

import { bundledPackages } from '../../tools/notices/bundled-packages.mjs';
import { libraryFiles } from '../../tools/workspace/library-files.mjs';

/** The folder of the CLI, two below the root of the repo. */
const APP_DIR = fileURLToPath(new URL('.', import.meta.url));

/** The program and the thread its scripts run in, each a file of its own beside the other. */
const ENTRIES = { mandor: 'src/mandor.ts', 'script-worker': 'src/script-worker.ts' };

/** Only the program is run by name, from the `bin` of the manifest: it alone says what runs it. */
const BANNERS: Partial<Record<string, string>> = { mandor: '#!/usr/bin/env node' };

function bannerOf(chunk: { name: string }): string {
    return BANNERS[chunk.name] ?? '';
}

// The CLI is a node program and ships as one: every package of the repo and every library it uses
// goes inside the files it builds, so the package published depends on nothing at run time.
// `node22` is the oldest node its manifest accepts, the LTS a CI of somebody else runs. What the
// build bundles is noted for the notices the package carries: see tools/notices.
export default defineConfig({
    // Read by `--version` where the manifest declares no release.
    define: {
        __MANDOR_BUILT_AT__: JSON.stringify(
            new Date().toISOString().replace(/\D/gu, '').slice(0, 12),
        ),
    },
    ssr: { noExternal: true, target: 'node' },
    resolve: { alias: libraryFiles },
    plugins: [
        bundledPackages({
            outDir: join(APP_DIR, 'out', 'licenses'),
            root: join(APP_DIR, '..', '..'),
            target: 'cli',
        }),
    ],
    build: {
        ssr: true,
        target: 'node22',
        outDir: 'dist',
        emptyOutDir: true,
        rolldownOptions: {
            input: ENTRIES,
            output: {
                format: 'es',
                entryFileNames: '[name].mjs',
                chunkFileNames: 'chunks/[name]-[hash].mjs',
                banner: bannerOf,
            },
        },
    },
});
