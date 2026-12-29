import { z } from 'zod';

import type { CliIo } from '../cli/cli-io.js';
import { readGivenFile } from '../cli/read-given-path.js';
import { UsageError } from '../cli/usage-error.js';
import type { InputSource } from './tool-options.js';

const COMMAND = 'mandor tool';

/** What every tool takes: fields by name. What each field must be is the tool's to say. */
const FIELDS = z.record(z.string(), z.unknown());

/** How the text of each source is read. */
const READERS: Record<InputSource['kind'], (io: CliIo, value: string) => Promise<string>> = {
    text: (_io, text) => Promise.resolve(text),
    file: async (io, path) => (await readGivenFile(COMMAND, path, io.signal)).text,
    stdin: (io) => io.stdin(),
    none: () => Promise.resolve('{}'),
};

/** Windows PowerShell 5.1 takes the quotes of an argument away: an object that lost every one. */
function quotesHint(text: string, kind: InputSource['kind']): string {
    const stripped = kind === 'text' && text.trim().startsWith('{') && !text.includes('"');

    return stripped
        ? ' Windows PowerShell takes the quotes of an argument away: pass it with --input <file>, or "-" and stdin.'
        : '';
}

function parsed(text: string, kind: InputSource['kind']): unknown {
    try {
        // What Windows writes may open with a byte order mark, which is no JSON.
        return JSON.parse(text.replace(/^\uFEFF/u, ''));
    } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);

        throw new UsageError(`The input is not JSON: ${reason}${quotesHint(text, kind)}`);
    }
}

/** The fields a tool is handed, from wherever the command says they are. */
export async function toolInput(io: CliIo, source: InputSource): Promise<Record<string, unknown>> {
    const text = await READERS[source.kind](io, source.value);
    const fields = FIELDS.safeParse(parsed(text, source.kind));

    if (!fields.success) {
        throw new UsageError('The input of a tool is a JSON object: {"field": value}.');
    }

    return fields.data;
}
