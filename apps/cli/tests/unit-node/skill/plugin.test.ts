// The plugin of Claude Code at `plugins/mandor`: it is installed by copying that folder alone, and
// its server is `mandor mcp` with the one permission the person chose.
import { lstat, readdir, readFile } from 'node:fs/promises';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { mcpOptions } from '../../../src/mcp/mcp-options.js';

const ROOT = fileURLToPath(new URL('../../../../..', import.meta.url));
const PLUGIN = join(ROOT, 'plugins', 'mandor');

const MARKETPLACE = z.object({
    name: z.string(),
    owner: z.object({ name: z.string() }),
    plugins: z.array(z.object({ name: z.string(), source: z.string() })),
});

const MANIFEST = z.object({
    name: z.string(),
    version: z.string(),
    userConfig: z.object({
        permission: z.object({
            type: z.literal('string'),
            title: z.string(),
            description: z.string(),
            options: z.array(z.string()),
            default: z.string(),
        }),
    }),
});

const SERVERS = z.object({
    mcpServers: z.record(z.string(), z.object({ command: z.string(), args: z.array(z.string()) })),
});

const PACKAGE = z.object({ name: z.string() });

async function json<T>(schema: z.ZodType<T>, ...path: string[]): Promise<T> {
    return schema.parse(JSON.parse(await readFile(join(ROOT, ...path), 'utf8')));
}

function manifest() {
    return json(MANIFEST, 'plugins', 'mandor', '.claude-plugin', 'plugin.json');
}

async function filesOfPlugin(): Promise<string[]> {
    const entries = await readdir(PLUGIN, { recursive: true, withFileTypes: true });

    return entries
        .filter((entry) => !entry.isDirectory())
        .map((entry) => join(entry.parentPath, entry.name));
}

/** The files a text of markdown links to, leaving out the addresses of the web and the anchors. */
function linkedFrom(text: string): string[] {
    return [...text.matchAll(/\]\((?<target>[^)#\s]+)(?:#[^)]*)?\)/gu)]
        .map(({ groups }) => groups?.['target'] ?? '')
        .filter((target) => !/^[a-z]+:/u.test(target));
}

describe('the plugin of an agent', () => {
    it('is offered by the marketplace of the repo, from its folder', async () => {
        const market = await json(MARKETPLACE, '.claude-plugin', 'marketplace.json');
        const { name } = await manifest();

        expect(market.plugins).toEqual([{ name, source: './plugins/mandor' }]);
    });

    it('starts the server of the published CLI with the permission chosen', async () => {
        const { mcpServers } = await json(SERVERS, 'plugins', 'mandor', '.mcp.json');
        const { name } = await json(PACKAGE, 'apps', 'cli', 'package.json');

        expect(mcpServers).toEqual({
            mandor: {
                command: 'npx',
                args: ['-y', name, 'mcp', '--permission', '${user_config.permission}'],
            },
        });
    });

    /** A value the server refuses would leave the person with no server at all. */
    it('offers only permissions the server takes, and the least one by default', async () => {
        const { userConfig } = await manifest();
        const { options, default: chosen } = userConfig.permission;
        const allowed = options.map((value) => mcpOptions(['--permission', value]));

        expect(allowed).toHaveLength(4);
        expect(chosen).toBe('write');
        expect(mcpOptions(['--permission', chosen])).toEqual(mcpOptions([]));
    });

    it('reaches nothing outside its folder', async () => {
        const files = await filesOfPlugin();
        const outside: string[] = [];

        for (const file of files) {
            expect((await lstat(file)).isSymbolicLink(), file).toBe(false);

            for (const target of linkedFrom(await readFile(file, 'utf8'))) {
                const reached = relative(PLUGIN, resolve(dirname(file), target));

                outside.push(...(reached.startsWith('..') ? [`${file}: ${target}`] : []));
            }
        }

        expect(files.length).toBeGreaterThan(10);
        expect(outside).toEqual([]);
    });
});
