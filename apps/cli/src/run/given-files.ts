import { resolve } from 'node:path';

import type { FileSupply } from '@mandor/runner';

import { assertGivenFile } from '../cli/read-given-path.js';
import { UsageError } from '../cli/usage-error.js';
import type { RunOptions } from './run-options.js';

const ADVICE =
    'Choose it in the app, or pass it with --file <field>=<path> (--body-file <path> for a binary body)';

/** A file written on the command line, as a path from anywhere; refused when it is not one. */
async function filePathOf(written: string): Promise<string> {
    await assertGivenFile('mandor run', written);

    return resolve(written);
}

/** The field and the path of one `--file`; the path may hold a `=` of its own. */
function fieldAndPath(written: string): [string, string] {
    const at = written.indexOf('=');
    const field = written.slice(0, at);
    const path = written.slice(at + 1);

    if (at < 1 || path === '') {
        throw new UsageError(`--file takes <field>=<path>, not "${written}".`);
    }

    return [field, path];
}

/**
 * The files of a run the command names, for a machine with no app to choose them in. A field
 * named several times takes all of its files.
 */
export async function givenFiles({
    files,
    bodyFile,
}: Pick<RunOptions, 'files' | 'bodyFile'>): Promise<FileSupply> {
    const fields = new Map<string, string[]>();

    for (const written of files) {
        const [field, path] = fieldAndPath(written);

        fields.set(field, [...(fields.get(field) ?? []), await filePathOf(path)]);
    }

    const body = bodyFile === null ? {} : { body: await filePathOf(bodyFile) };

    return { advice: ADVICE, given: { fields, ...body } };
}
