import { resolve } from 'node:path';

import type { CurlFile } from '@mandor/codegen';
import type { FileSupply } from '@mandor/runner';
import type { CurlNotice } from '@mandor/schema';

import type { CliIo } from '../cli/cli-io.js';
import { assertGivenFile, readGivenFile } from '../cli/read-given-path.js';
import { UsageError } from '../cli/usage-error.js';
import { type CurlCommand, type ReadCurl, readCurl } from './curl-command.js';

const COMMAND = 'mandor send';

/** The files of a command read for sending: the request, and the ones that go as their bytes. */
export type CurlSend = Pick<ReadCurl, 'request' | 'notices' | 'output'> & { files: FileSupply };

/** Where the text of a file comes from: `-` is stdin, unless the command came from there. */
type Source = Pick<CliIo, 'stdin' | 'signal'> & { commandFromStdin: boolean };

async function textOf(path: string, source: Source): Promise<string> {
    if (path !== '-') {
        const file = await readGivenFile(COMMAND, path, source.signal);

        return file.text;
    }

    if (source.commandFromStdin) {
        throw new UsageError('The command came from stdin: no file of it can be read from there.');
    }

    return source.stdin();
}

async function textsOf(files: readonly CurlFile[], source: Source): Promise<Map<string, string>> {
    const texts = new Map<string, string>();

    for (const { path } of files.filter((file) => file.as === 'text')) {
        texts.set(path, await textOf(path, source));
    }

    return texts;
}

async function givenOf(files: readonly CurlFile[]): Promise<FileSupply> {
    const fields = new Map<string, string[]>();
    let body: string | undefined;

    for (const { field, path } of files.filter((file) => file.as === 'bytes')) {
        await assertGivenFile(COMMAND, path);

        if (field === null) {
            body = resolve(path);
        } else {
            fields.set(field, [...(fields.get(field) ?? []), resolve(path)]);
        }
    }

    return { given: { fields, body } };
}

/** A notice of a file the request does not keep says nothing of a send that read it. */
function said({ code }: CurlNotice): boolean {
    return code !== 'dataFileCopy' && code !== 'formFileCopy';
}

/**
 * The command with its files: the person wrote their paths, so each one is read. A file that is
 * the whole body, or a field of a form, goes as its bytes; any other is read into its text.
 */
export async function curlWithFiles(
    command: CurlCommand,
    { files }: Pick<ReadCurl, 'files'>,
    source: Source,
): Promise<CurlSend> {
    const texts = await textsOf(files, source);
    const { request, notices, output } = readCurl(command, texts);

    return { request, output, notices: notices.filter(said), files: await givenOf(files) };
}
