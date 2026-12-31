import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { runnerImport } from 'vite';

import { libraryFiles } from '../workspace/library-files.mjs';

import { boundsOf, fieldsOf, typeOf } from './docs-fields.mjs';
import { escapeHtml } from './page-source.mjs';

/*
 * The reference of the tools, written when the site is built from the server `mandor mcp` serves:
 * the same registry `mandor tool <name> --help --json` reads, so no field stays behind. What the
 * server says in English is put in the other languages by `site/docs/tools.json`.
 */

const CATALOG = join(
    dirname(fileURLToPath(import.meta.url)),
    '../../apps/cli/src/tool/tool-catalog.ts',
);

/** The words of the app, where the reasons an export names are said. */
const LANG = join(dirname(fileURLToPath(import.meta.url)), '../../packages/i18n/src/lang');

/** Where a page asks for the reference of a tool. */
const TOOL = /<!-- tool:(?<name>[a-z_]+) -->/gu;

/** Where a page asks for what each reason of an export report means. */
const REASONS = /<!-- export-reasons -->/gu;

let listed;

/** A server started with nothing allowed: it is only asked which tools it has. */
function context() {
    return {
        io: { version: '0.0.0', updated: () => false },
        repos: [],
        origin: null,
        app: null,
        allow: { execute: false, secretsEnv: false, scripts: false },
        ended: new AbortController().signal,
    };
}

/**
 * The tools of a loaded module of the catalog, by their name.
 *
 * @param {{ toolCatalog: (asked: object) => Promise<{ name: string }[]> }} catalog
 */
export async function toolsOf({ toolCatalog }) {
    const tools = await toolCatalog(context());

    return new Map(tools.map((tool) => [tool.name, tool]));
}

async function load() {
    const { module } = await runnerImport(CATALOG, {
        configFile: false,
        logLevel: 'error',
        resolve: { alias: libraryFiles },
    });

    return toolsOf(module);
}

/** Every tool of the server by its name, read once. */
export function toolsByName() {
    listed ??= load();

    return listed;
}

/** Text of the server as a page shows it: what it marks as code, as code. */
function marked(text) {
    return escapeHtml(text).replace(/`(?<code>[^`]+)`/gu, '<code>$<code></code>');
}

/** The languages `site/docs/tools.json` puts the words of the server into. */
const PUT_INTO = new Set(['es']);

/**
 * What the server says: in the language of the page, or the build stops at what is missing. In a
 * language it is not put into, it is shown as the agent gets it, in English.
 */
function told(text, translated, { code, what }) {
    const found = PUT_INTO.has(code) ? translated : text;

    if (found === undefined) {
        throw new Error(`site/docs/tools.json has no ${code} text for ${what}.`);
    }

    return PUT_INTO.has(code) || code === 'en'
        ? marked(found)
        : `<span lang="en" dir="ltr">${marked(found)}</span>`;
}

/** What a field does: what the server says of it, or what the documentation says instead. */
function about(tool, field, { code, texts }) {
    const { description } = field.shape;
    const keys = [
        `${tool}.${field.path}`,
        field.path,
        field.path.replace(/^request\./u, ''),
        field.name,
    ];
    const written = keys.map((key) => texts.fields[key]).find(Boolean);
    const note = texts.notes[`${tool}.${field.path}`]?.[PUT_INTO.has(code) ? code : 'en'];
    const own =
        description === undefined
            ? told(written?.en, written?.[code], { code, what: keys[0] })
            : told(description, texts.described[description], { code, what: description });

    return note === undefined ? own : `${own} ${marked(note)}`;
}

function needOf({ required, parent }, words) {
    if (!required) {
        return words.no;
    }

    return parent === null ? words.yes : words.inside.replace('{parent}', `<code>${parent}</code>`);
}

function rowOf(tool, field, options) {
    const { words } = options;
    const bounds = boundsOf(field.shape, words);
    const type = typeOf(field.shape, words);

    return `<tr${field.required ? ' data-required' : ''}><td><code>${field.path}</code></td><td>${bounds === '' ? type : `${type}, ${bounds}`}</td><td>${needOf(field, words)}</td><td>${about(tool, field, options)}</td></tr>`;
}

function tableOf(tool, options) {
    const fields = fieldsOf(tool.inputSchema);
    const { words } = options;

    if (fields.length === 0) {
        return `<p>${words.noFields}</p>`;
    }

    const head = [words.field, words.type, words.required, words.what]
        .map((column) => `<th>${column}</th>`)
        .join('');
    const rows = fields.map((field) => rowOf(tool.name, field, options)).join('');

    return `<table class="options" data-of="${tool.name}"><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table>`;
}

/** What calling a tool may do, and the permission it asks for. */
function factsOf({ annotations = {}, requires }, words) {
    const does = [
        [annotations.readOnlyHint, words.reads],
        [annotations.destructiveHint, words.destroys],
        [true, words.writes],
    ].find(([applies]) => applies)[1];
    const network = annotations.openWorldHint ? [words.network] : [];
    const permission = requires === null ? words.noPermission : words.needsSend;

    return [does, ...network, permission].join(' · ');
}

function referenceOf(tool, options) {
    const { code, texts, words } = options;
    const said = told(tool.description, texts.about[tool.name], { code, what: tool.name });

    return `<div class="tool" data-tool="${tool.name}"><p class="tool-facts">${factsOf(tool, words)}</p><figure class="tool-about"><figcaption>${words.told}</figcaption><p>${said}</p></figure>${tableOf(tool, options)}</div>`;
}

/** Each code the report of an export names, said as the window says it. */
function reasonsOf({ code, words }) {
    const { loss } = JSON.parse(readFileSync(join(LANG, code, 'export.json'), 'utf8'));
    const rows = Object.entries(loss).map(([why, text]) => {
        const said = text.replaceAll('{{format}}', words.theFormat);
        const sentence = said.charAt(0).toUpperCase() + said.slice(1);

        return `<tr><td><code>${why}</code></td><td>${escapeHtml(sentence)}</td></tr>`;
    });
    const head = `<tr><th>${words.reason}</th><th>${words.means}</th></tr>`;

    return `<div class="table-wrap"><table><thead>${head}</thead><tbody>${rows.join('')}</tbody></table></div>`;
}

/**
 * The page with the reference of each tool it asks for in its place.
 *
 * @param {string} body
 * @param {{ tools: Map<string, object>; texts: object; words: object; code: string; name: string }} options
 */
export function withTools(body, options) {
    const reasoned = body.replace(REASONS, () => reasonsOf(options));

    return reasoned.replace(TOOL, (...match) => {
        const { name } = match.at(-1);
        const tool = options.tools.get(name);

        if (tool === undefined) {
            throw new Error(`${options.name}: the server has no tool ${name}.`);
        }

        return referenceOf(tool, options);
    });
}
