import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { appBuildConfig } from '../../workspace/app-build-config.mjs';
import { keptOffStart, OFF_START } from '../../workspace/start-libraries.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const REACT = '/repo/node_modules/react/index.js';

function chunk(fileName, { isEntry = false, imports = [], modules = {} } = {}) {
    const name = fileName.replace(/^chunks\/|\.js$/gu, '');

    return { fileName, name, isEntry, imports, modules };
}

/** What the guard says of a bundle of main; nothing when it lets it through. */
function complaintOf(libraries, ...chunks) {
    const bundle = Object.fromEntries(chunks.map((one) => [one.fileName, one]));
    let complaint = '';
    const context = {
        error: (message) => {
            complaint = message;
        },
    };

    keptOffStart('start', libraries).generateBundle.handler.call(context, {}, bundle);

    return complaint;
}

describe('what main loads as it starts (keptOffStart)', () => {
    it('fails for a library a chunk of the start carries, however far down', () => {
        const complaint = complaintOf(
            ['react', 'undici'],
            chunk('start.js', { isEntry: true, imports: ['chunks/a.js'] }),
            chunk('chunks/a.js', { imports: ['chunks/b.js'] }),
            chunk('chunks/b.js', { modules: { [REACT]: { renderedLength: 90 } } }),
        );

        expect(complaint).toBe('main loads at start what it has to leave for later: react');
    });

    it('fails for a library left outside the bundle and imported outright, by any of its files', () => {
        const complaint = complaintOf(
            ['@scope/library', 'undici'],
            chunk('start.js', { isEntry: true, imports: ['undici', '@scope/library/part'] }),
        );

        expect(complaint).toContain('@scope/library, undici');
    });

    it('lets through what only import() reaches, what was shaken out and the other entries', () => {
        const complaint = complaintOf(
            ['react', 'undici'],
            chunk('start.js', {
                isEntry: true,
                modules: { [REACT]: { renderedLength: 0 } },
            }),
            chunk('chunks/later.js', { imports: ['undici'] }),
            chunk('script-worker.js', { isEntry: true, imports: ['undici'] }),
        );

        expect(complaint).toBe('');
    });

    it.each(Object.keys(OFF_START))('is in the build of main of %s', (app) => {
        const { main } = appBuildConfig({
            appDir: join(ROOT, 'apps', app),
            mainEntry: `src/main/start-${app}.ts`,
        });

        expect(main.plugins.map((plugin) => plugin.name)).toContain('mandor:kept-off-start');
    });
});
