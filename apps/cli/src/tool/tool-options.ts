import { parseArgs } from 'node:util';

import { textOf } from '../cli/option-value.js';
import { usageOf } from '../cli/usage-of.js';
import { UsageError } from '../cli/usage-error.js';
import { type McpOptions, SERVER_OPTIONS, serverAskOf } from '../mcp/mcp-options.js';

const OPTIONS = {
    ...SERVER_OPTIONS,
    input: { type: 'string' },
    json: { type: 'boolean' },
    batch: { type: 'string' },
    'stop-on-error': { type: 'boolean' },
} as const;

/** Where the JSON a tool takes is: written here, in a file, on stdin or nowhere. */
export type InputSource = {
    kind: 'text' | 'file' | 'stdin' | 'none';
    /** The JSON written here, or the path of its file; empty for the others. */
    value: string;
};

/** Calls written one a line: the file that holds them, or `-` for stdin. */
export type BatchAsk = { source: string; stopOnError: boolean };

/** What `mandor tool` was asked: which tool, with what, and how the server it runs in starts. */
export type ToolOptions = McpOptions & {
    name: string | null;
    input: InputSource;
    json: boolean;
    batch: BatchAsk | null;
};

/** `-` is stdin wherever a path or the JSON may stand. */
function sourceOf(written: string | undefined, file: string | null): InputSource {
    if (written !== undefined && file !== null) {
        throw new UsageError('Pass the JSON as an argument or with --input, not both.');
    }

    if (written === '-' || file === '-') {
        return { kind: 'stdin', value: '' };
    }

    if (file !== null) {
        return { kind: 'file', value: file };
    }

    if (written !== undefined) {
        return { kind: 'text', value: written };
    }

    return { kind: 'none', value: '' };
}

/** A batch names each tool and its JSON in its lines: the command names none. */
function batchOf(source: string | null, stopOnError: boolean, named: boolean): BatchAsk | null {
    if (source === null) {
        if (stopOnError) {
            throw new UsageError('--stop-on-error goes only with --batch.');
        }

        return null;
    }

    if (named) {
        throw new UsageError(
            'With --batch the tool and its JSON go in each line: pass no name, JSON or --input.',
        );
    }

    return { source, stopOnError };
}

/** Reads the arguments of `mandor tool`: the flags of `mandor mcp`, a name and its JSON. */
export function toolOptions(args: readonly string[]): ToolOptions {
    const { values, positionals } = usageOf(() =>
        parseArgs({ args: [...args], options: OPTIONS, allowPositionals: true, strict: true }),
    );
    const [name, written, ...rest] = positionals;
    const input = sourceOf(written, textOf(values.input));

    if (rest.length > 0) {
        throw new UsageError('A tool takes one JSON: quote it, or hand it with --input <file>.');
    }

    const named = name !== undefined || input.kind !== 'none';
    const batch = batchOf(textOf(values.batch), values['stop-on-error'] === true, named);

    if (name === undefined && input.kind !== 'none') {
        throw new UsageError('Name the tool the JSON is for: mandor tool <name>.');
    }

    return {
        ...serverAskOf(values),
        name: name ?? null,
        input,
        json: values.json === true,
        batch,
    };
}
