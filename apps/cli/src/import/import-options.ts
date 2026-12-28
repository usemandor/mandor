import { parseArgs } from 'node:util';

import { listOf, textOf } from '../cli/option-value.js';
import { UsageError } from '../cli/usage-error.js';
import { usageOf } from '../cli/usage-of.js';

const OPTIONS = {
    workspace: { type: 'string' },
    'new-workspace': { type: 'string' },
    'convert-scripts': { type: 'boolean' },
    prune: { type: 'boolean' },
    'dry-run': { type: 'boolean' },
    json: { type: 'boolean' },
    repo: { type: 'string', multiple: true },
    origin: { type: 'string' },
    help: { type: 'boolean', short: 'h' },
} as const;

/** What `mandor import` was asked: what to read, into which workspace, and how. */
export type ImportOptions = {
    /** The files and folders of the document, as written. */
    paths: string[];
    /** The workspace it lands in, by name or id. */
    workspace: string | null;
    /** The import makes a workspace of its own: its name, or `''` for the one the document says. */
    newWorkspace: string | null;
    /** Write in `mandor.` what the scripts of another app name of it. */
    convertScripts: boolean;
    /** Also remove what the document wrote before and no longer carries. */
    prune: boolean;
    /** Tell what it would do, and write nothing. */
    dryRun: boolean;
    json: boolean;
    repos: string[];
    origin: string | null;
    help: boolean;
};

/** `--new-workspace` may come with no name: the document names the workspace then. */
function withName(args: readonly string[]): string[] {
    return args.map((arg, index) => {
        const next = args[index + 1];
        const alone = next === undefined || next.startsWith('-');

        return arg === '--new-workspace' && alone ? '--new-workspace=' : arg;
    });
}

/** Reads the arguments of `mandor import`; anything node does not take is a command written wrong. */
export function importOptions(args: readonly string[]): ImportOptions {
    const { values, positionals } = usageOf(() =>
        parseArgs({
            args: withName(args),
            options: OPTIONS,
            allowPositionals: true,
            strict: true,
        }),
    );

    if (values.workspace !== undefined && values['new-workspace'] !== undefined) {
        throw new UsageError('Pass --workspace or --new-workspace, not both.');
    }

    return {
        paths: positionals,
        workspace: textOf(values.workspace),
        newWorkspace: textOf(values['new-workspace']),
        convertScripts: values['convert-scripts'] === true,
        prune: values.prune === true,
        dryRun: values['dry-run'] === true,
        json: values.json === true,
        repos: listOf(values.repo),
        origin: textOf(values.origin),
        help: values.help === true,
    };
}
