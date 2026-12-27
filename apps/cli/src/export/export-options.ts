import { parseArgs } from 'node:util';

import { commaListOf, listOf, textOf } from '../cli/option-value.js';
import { UsageError } from '../cli/usage-error.js';
import { usageOf } from '../cli/usage-of.js';
import { writtenFormatIds } from '../import/app-imports.js';
import { PARTS, type Part } from './tailor-data.js';

/** What `--out` says when it means stdout. */
export const STDOUT = '-';

const OPTIONS = {
    format: { type: 'string' },
    id: { type: 'string' },
    tags: { type: 'string', multiple: true },
    'exclude-tags': { type: 'string', multiple: true },
    out: { type: 'string' },
    check: { type: 'boolean' },
    repo: { type: 'string', multiple: true },
    origin: { type: 'string' },
    title: { type: 'string' },
    'doc-version': { type: 'string' },
    env: { type: 'string', multiple: true },
    doc: { type: 'string', multiple: true },
    connection: { type: 'string', multiple: true },
    variables: { type: 'string' },
    'json-document': { type: 'boolean' },
    without: { type: 'string', multiple: true },
    help: { type: 'boolean', short: 'h' },
} as const;

/** What becomes of a `{{name}}`: left as it was written, or written with its value. */
const VARIABLES = ['keep', 'resolve'] as const;

type VariablesMode = (typeof VARIABLES)[number];

/** What `mandor export` was asked: what to take out of which workspace, in which format. */
export type ExportOptions = {
    address: string | null;
    id: string | null;
    /** The id of the format to write, as the apps list it; empty only with `--help`. */
    format: string;
    /** Export only the items that wear one of these tags; empty exports them all. */
    tags: string[];
    /** Leave out the items that wear one of these tags. */
    excludeTags: string[];
    /** The file or folder to write; null, or `-`, is stdout. */
    out: string | null;
    /** Compare the document with what is at `out` and write nothing; it fails when they differ. */
    check: boolean;
    repos: string[];
    origin: string | null;
    /** The title the document carries in place of the workspace's name. */
    title: string | null;
    /** The version the document carries, for a format that has a place for one. */
    docVersion: string | null;
    /** Only these environments come out, by name or id; empty keeps them all. */
    envs: string[];
    /** The docs that come out, by title or file: only these of a workspace, and these along with a collection. */
    docs: string[];
    /** The connections that come out, by name or id, as the docs do. */
    connections: string[];
    /** The parts that do not come out. */
    without: Part[];
    variables: VariablesMode;
    /** The document comes out as JSON, whatever the name of its file says. */
    jsonDocument: boolean;
    help: boolean;
};

/** The parts of a `--without` list, each one a word of `PARTS` and nothing else. */
function partsOf(words: string[]): Part[] {
    const parts = PARTS.filter((part) => words.includes(part));
    const unknown = words.filter((word) => !parts.some((part) => part === word));

    if (unknown.length > 0) {
        throw new UsageError(
            `--without takes ${PARTS.join(', ')}; "${unknown.join('", "')}" is none of them.`,
        );
    }

    return parts;
}

/** The word of `--variables`, `keep` when it is not written. */
function variablesOf(word: string | undefined): VariablesMode {
    const mode = VARIABLES.find((each) => each === (word ?? 'keep'));

    if (mode === undefined) {
        throw new UsageError(
            `--variables takes ${VARIABLES.join(' or ')}; "${word ?? ''}" is neither.`,
        );
    }

    return mode;
}

/** Two options that ask for opposite things, or that have nothing to act on, are a command written wrong. */
function refuseContradiction(asked: {
    envs: readonly string[];
    docs: readonly string[];
    without: readonly Part[];
}): void {
    if (asked.envs.length > 0 && asked.without.includes('environments')) {
        throw new UsageError(
            '--env keeps environments and --without environments drops them: pick one.',
        );
    }

    if (asked.docs.length > 0 && asked.without.includes('docs')) {
        throw new UsageError('--doc keeps docs and --without docs drops them: pick one.');
    }
}

/** What `--out` cannot take with the rest: another syntax than it names, or nothing to compare with. */
function refuseOut(asked: {
    check: boolean;
    out: string | undefined;
    jsonDocument: boolean;
}): void {
    if (asked.jsonDocument && /\.ya?ml$/iu.test(asked.out ?? '')) {
        throw new UsageError('--json-document writes JSON: name a .json file with --out.');
    }

    if (asked.check && (asked.out === undefined || asked.out === STDOUT)) {
        throw new UsageError('--check compares with the file --out names: write --out <path>.');
    }
}

/** Reads the arguments of `mandor export`; anything node does not take is a command written wrong. */
export function exportOptions(args: readonly string[]): ExportOptions {
    const { values, positionals } = usageOf(() =>
        parseArgs({ args: [...args], options: OPTIONS, allowPositionals: true, strict: true }),
    );
    const [address, ...extra] = positionals;
    const help = values.help === true;

    if (extra.length > 0) {
        throw new UsageError(
            `export takes one address, not ${String(positionals.length)}: quote one that has spaces.`,
        );
    }

    if (values.format === undefined && !help) {
        throw new UsageError(
            `Name the format to write with --format: ${writtenFormatIds().join(', ')}.`,
        );
    }

    const without = partsOf(commaListOf(values.without));
    const envs = listOf(values.env);
    const docs = listOf(values.doc);
    const jsonDocument = values['json-document'] === true;

    refuseContradiction({ envs, docs, without });
    refuseOut({ check: values.check === true && !help, out: values.out, jsonDocument });

    return {
        address: textOf(address),
        id: textOf(values.id),
        format: values.format ?? '',
        tags: commaListOf(values.tags),
        excludeTags: commaListOf(values['exclude-tags']),
        out: textOf(values.out),
        check: values.check === true,
        repos: listOf(values.repo),
        origin: textOf(values.origin),
        title: textOf(values.title),
        docVersion: textOf(values['doc-version']),
        envs,
        docs,
        connections: listOf(values.connection),
        without,
        variables: variablesOf(values.variables),
        jsonDocument,
        help,
    };
}
