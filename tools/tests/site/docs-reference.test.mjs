import { access, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
    IMPORT_USAGE,
    LIST_USAGE,
    MAIN_USAGE,
    MCP_USAGE,
    SCHEMA_USAGE,
    VALIDATE_USAGE,
} from '../../../apps/cli/src/cli/usage.ts';
import { CURL_USAGE } from '../../../apps/cli/src/cli/curl-usage.ts';
import { RUN_USAGE } from '../../../apps/cli/src/cli/run-usage.ts';
import { SEND_USAGE } from '../../../apps/cli/src/cli/send-usage.ts';
import { EXPORT_USAGE } from '../../../apps/cli/src/export/export-usage.ts';
import { INIT_USAGE } from '../../../apps/cli/src/init/init-usage.ts';
import { TOOL_USAGE } from '../../../apps/cli/src/tool/tool-usage.ts';
import { startMcpSession } from '../../../apps/cli/tests/unit-node/support/mcp-session.ts';
import { PUBLISHED_CONTRACT_REVISIONS } from '../../../packages/schema/src/bundle/bundle-format.ts';

import { CODES, SITE_DIR } from './support/built-site.mjs';
import { buildDocsInTemp, docsPagesOf, documentOf } from './support/docs-site.mjs';
import { pageIn } from './support/search-site.mjs';

/** The pages that hold the reference of the tools, each with the tools it tells. */
const TOOL_PAGES = [
    'workspaces',
    'collections',
    'requests',
    'graphql',
    'examples',
    'environments',
    'docs',
    'connections',
    'send-and-test',
    'import-export',
].map((slug) => `mcp/${slug}.html`);

/** The page of each command and the help it must tell the options of. */
const COMMANDS = [
    ['init', 'cli/init.html', INIT_USAGE],
    ['run', 'cli/run-options.html', RUN_USAGE],
    ['ls', 'cli/ls.html', LIST_USAGE],
    ['send', 'cli/send.html', SEND_USAGE],
    ['curl', 'cli/curl.html', CURL_USAGE],
    ['import', 'cli/import.html', IMPORT_USAGE],
    ['export', 'cli/export.html', EXPORT_USAGE],
    ['validate', 'cli/validate.html', VALIDATE_USAGE],
    ['schema', 'cli/schema.html', SCHEMA_USAGE],
    ['tool', 'cli/tool.html', TOOL_USAGE],
    ['mcp', 'cli/mcp.html', MCP_USAGE],
];

/** Names a client gives its own files and settings, written where it is told how to add Mandor. */
const CLIENT_NAMES = new Set(['claude_desktop_config', 'mcp_servers']);

const USAGES = [MAIN_USAGE, ...COMMANDS.map(([, , usage]) => usage)];

let outDir;
let tools;

beforeAll(async () => {
    const appData = await mkdtemp(join(tmpdir(), 'mandor-docs-mcp-'));
    const allow = { execute: true, secretsEnv: true, scripts: true };
    const session = await startMcpSession(appData, { allow });
    const listed = await session.client.listTools();

    tools = new Map(listed.tools.map((tool) => [tool.name, tool.inputSchema]));
    await session.close();
    await rm(appData, { force: true, recursive: true, maxRetries: 10 });
    outDir = await buildDocsInTemp();
});

afterAll(async () => {
    await rm(outDir, { force: true, recursive: true, maxRetries: 10 });
});

function flagsOf(text) {
    return new Set(text.match(/--[a-z][a-z-]*[a-z]/gu));
}

/** The options a help lists, one per line, by their long name. */
function optionsOf(usage) {
    return [...usage.matchAll(/^ {2}(?:-\w, )?(?<flag>--[a-z][a-z-]*)/gmu)].map(
        ({ groups }) => groups.flag,
    );
}

/** The objects a value may be, through unions, lists and maps. */
function objectsIn(schema) {
    const union = schema.anyOf ?? schema.oneOf;

    if (union !== undefined) {
        return union.flatMap(objectsIn);
    }

    if (schema.properties !== undefined) {
        return [schema];
    }

    const inside = [schema.items, schema.additionalProperties].flat();

    return inside.filter((each) => typeof each === 'object').flatMap(objectsIn);
}

/** The fields of an input, those of an object in it by `object.field`, each told if required. */
function fieldsOf({ properties = {}, required = [] }, prefix = '') {
    return Object.entries(properties).flatMap(([name, schema]) => {
        const under = objectsIn(schema).flatMap((each) => fieldsOf(each, `${prefix}${name}.`));
        const once = new Map(under.map((field) => [field.name, field]));

        return [
            { name: `${prefix}${name}`, required: required.includes(name), schema },
            ...once.values(),
        ];
    });
}

/** The rows of the table of options a page gives for a command or a tool. */
async function rowsOf(page, subject) {
    const document = await documentOf(outDir, page);
    const rows = document.querySelectorAll(`table[data-of="${subject}"] tbody tr`);

    return [...rows].map((row) => ({
        named: row.querySelector('td:first-child code').textContent,
        required: row.hasAttribute('data-required'),
    }));
}

/** The calls a page shows as their input alone: the tool said above each, and the fields given. */
async function callsOf(page) {
    const figures = (await documentOf(outDir, page)).querySelectorAll('figure.example');

    return [...figures].flatMap((figure) => {
        const sent = figure.querySelector('pre:not(.output) code.language-json');

        if (sent === null) {
            return [];
        }

        const tool = figure.querySelector('figcaption code')?.textContent;

        return [{ page, tool, given: Object.keys(JSON.parse(sent.textContent)) }];
    });
}

/** What a person types or an agent writes on a page: its code, but what a program answers. */
async function codeOf(page) {
    const article = (await documentOf(outDir, page)).querySelector('article');

    for (const output of article.querySelectorAll('pre.output')) {
        output.remove();
    }

    return [...article.querySelectorAll('code')]
        .map((code) => code.textContent)
        .filter((text) => !text.startsWith('error:'))
        .join('\n');
}

describe.each(CODES)('the reference in %s', (code) => {
    it('tells every flag of mandor run in its table of options', async () => {
        const rows = await rowsOf(pageIn(code, 'cli/run-options.html'), 'mandor run');
        const told = flagsOf(rows.map(({ named }) => named).join(' '));

        expect([...told].sort()).toEqual([...flagsOf(RUN_USAGE)].sort());
    });

    it('names no flag that mandor run does not take', async () => {
        const pages = (await docsPagesOf(outDir, code)).filter((page) =>
            page.startsWith('cli/run'),
        );
        const written = await Promise.all(pages.map((page) => codeOf(pageIn(code, page))));
        const known = flagsOf(RUN_USAGE);

        expect(pages).toHaveLength(3);
        expect([...flagsOf(written.join('\n'))].filter((flag) => !known.has(flag))).toEqual([]);
    });

    it.each(COMMANDS)('tells every option of mandor %s', async (command, page, usage) => {
        const rows = await rowsOf(pageIn(code, page), `mandor ${command}`);
        const told = rows.flatMap(({ named }) => [...flagsOf(named)]);

        expect([...new Set(told)].sort()).toEqual([...new Set(optionsOf(usage))].sort());
    });

    it('has a page for every command of the help', async () => {
        const pages = await docsPagesOf(outDir, code);
        const [listed] = MAIN_USAGE.split('Commands:\n')[1].split('\n\n');
        const commands = [...listed.matchAll(/^ {2}(?<name>[a-z]+) /gmu)].map(
            ({ groups }) => `cli/${groups.name}.html`,
        );

        expect(commands.length).toBeGreaterThan(5);
        expect(commands.filter((page) => !pages.includes(page))).toEqual([]);
    });

    it('names no flag on its command line pages that no command takes', async () => {
        const pages = (await docsPagesOf(outDir, code)).filter((page) => page.startsWith('cli/'));
        const written = await Promise.all(pages.map((page) => codeOf(pageIn(code, page))));
        const known = new Set(USAGES.flatMap((usage) => [...flagsOf(usage)]));

        expect([...flagsOf(written.join('\n'))].filter((flag) => !known.has(flag))).toEqual([]);
    });

    it('says above each call of a tool which one it is, one that takes what it shows', async () => {
        const pages = (await docsPagesOf(outDir, code)).filter((page) => page.startsWith('mcp/'));
        const calls = await Promise.all(pages.map((page) => callsOf(pageIn(code, page))));
        const wrong = calls.flat().filter(({ tool, given }) => {
            const taken = tools.get(tool)?.properties;

            return taken === undefined || given.some((field) => !(field in taken));
        });

        expect(calls.flat().length).toBeGreaterThan(20);
        expect(wrong).toEqual([]);
    });

    it('tells each tool of the server on one page, field by field', async () => {
        const found = await Promise.all(
            TOOL_PAGES.map(async (page) => {
                const document = await documentOf(outDir, pageIn(code, page));

                return [...document.querySelectorAll('[data-tool]')].map((node) => ({
                    name: node.dataset.tool,
                    page,
                }));
            }),
        );
        const told = found.flat();

        expect(told.map(({ name }) => name).sort()).toEqual([...tools.keys()].sort());

        for (const { name, page } of told) {
            const rows = await rowsOf(pageIn(code, page), name);
            const byName = (a, b) => a.name.localeCompare(b.name);
            const wanted = fieldsOf(tools.get(name)).map(({ name, required }) => ({
                name,
                required,
            }));

            expect(
                rows.map(({ named, required }) => ({ name: named, required })).sort(byName),
                name,
            ).toEqual(wanted.sort(byName));
        }
    });

    it('names no tool that the server does not have', async () => {
        const pages = (await docsPagesOf(outDir, code)).filter((page) => page.startsWith('mcp/'));
        const written = await Promise.all(pages.map((page) => codeOf(pageIn(code, page))));
        const named = written.join('\n').match(/\b[a-z]+(?:_[a-z]+)+\b/gu);

        expect(named).toContain('send_request');
        expect(named.filter((name) => !tools.has(name) && !CLIENT_NAMES.has(name))).toEqual([]);
    });
});

describe('the translations of the reference of the tools', () => {
    it('keeps no text the server no longer says', async () => {
        const path = join(SITE_DIR, 'docs', 'tools.json');
        const { about, described, fields } = JSON.parse(await readFile(path, 'utf8'));
        const every = [...tools].flatMap(([tool, schema]) =>
            fieldsOf(schema).map((field) => ({ tool, ...field })),
        );
        const texts = new Set(every.map(({ schema }) => schema.description));
        const keys = new Set(
            every
                .filter(({ schema }) => schema.description === undefined)
                .flatMap(({ tool, name }) => [
                    `${tool}.${name}`,
                    name,
                    name.replace(/^request\./u, ''),
                    name.split('.').at(-1),
                ]),
        );

        expect(Object.keys(about).filter((name) => !tools.has(name))).toEqual([]);
        expect(Object.keys(described).filter((text) => !texts.has(text))).toEqual([]);
        expect(Object.keys(fields).filter((key) => !keys.has(key))).toEqual([]);
    });
});

describe('the contract of the workspace file in the documentation', () => {
    const PAGE = 'reference/workspace-file.html';
    const CONTRACT = 'packages/interop-formats/contract/workspace';

    it.each(CODES)(
        'says in %s what every published revision adds, the newest last',
        async (code) => {
            const document = await documentOf(outDir, pageIn(code, PAGE));
            const told = Array.from(document.querySelectorAll('td:first-child > code'), (cell) =>
                cell.textContent.trim(),
            ).filter((text) => /^\d+\.\d+\.\d+$/u.test(text));

            expect(told).toStrictEqual([...PUBLISHED_CONTRACT_REVISIONS]);
        },
    );

    it.each(CODES)('points in %s only at files of the newest revision', async (code) => {
        const document = await documentOf(outDir, pageIn(code, PAGE));
        const files = Array.from(
            document.querySelectorAll('a[href*="/schemas/workspace/"]'),
            (link) => link.getAttribute('href').split('/schemas/workspace/')[1],
        );

        expect(files.length).toBeGreaterThan(5);

        for (const file of files) {
            expect(file.split('/')[0]).toBe(PUBLISHED_CONTRACT_REVISIONS.at(-1));
            await expect(access(join(SITE_DIR, '..', CONTRACT, file))).resolves.toBeUndefined();
        }
    });
});
