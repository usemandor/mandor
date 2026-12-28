import { type CurlReading, curlReadingOf, curlRequestOf } from '@mandor/codegen';
import type { CurlNotice, CurlRequest } from '@mandor/schema';

import { UsageError } from '../cli/usage-error.js';
import { invalidText } from './curl-notes.js';

/** A curl command as it was handed: the words a shell split, or one text still to split. */
export type CurlCommand = string | readonly string[];

/** A command read: its request, what it said that is not followed, and the files it names. */
export type ReadCurl = {
    request: CurlRequest;
    notices: CurlNotice[];
    files: CurlReading['files'];
    /** Where `-o` writes the answer; null where it prints it. */
    output: string | null;
};

/** `-` is stdout, where a send prints the answer anyway. */
const TO_STDOUT: ReadonlySet<string> = new Set(['-']);

/** Where `-o` points, when it is a file. */
function outputOf(unheeded: CurlReading['unheeded']): string | null {
    const value = unheeded.find((arg) => arg.name === 'output')?.value ?? null;

    return value === null || TO_STDOUT.has(value) ? null : value;
}

/** The options a send would have followed in curl, each named by the way it was written. */
function notFollowed(unheeded: CurlReading['unheeded']): CurlNotice[] {
    return unheeded
        .filter((arg) => arg.name !== 'output')
        .map(({ flag }) => ({ code: 'unsupportedOption', subject: flag }));
}

/** A text that does not start with `curl` is what would follow it. */
function asText(text: string): string {
    const read = curlRequestOf(text);

    return read.kind === 'invalid' && read.reason === 'notCurl' ? `curl ${text}` : text;
}

/**
 * The command of the arguments of `mandor send`: `-` reads it from stdin, one word with blanks
 * is a whole command still to split, and any other words come split by the shell already.
 */
export async function curlCommand(
    words: readonly string[],
    stdin: () => Promise<string>,
): Promise<CurlCommand> {
    const [only = ''] = words.length === 1 ? words : [];

    if (only === '-') {
        return asText(await stdin());
    }

    return /\s/u.test(only) ? asText(only) : words;
}

/** The request of a command, with the files in `contents` read into it. */
export function readCurl(command: CurlCommand, contents?: ReadonlyMap<string, string>): ReadCurl {
    const { parsed, files, unheeded } = curlReadingOf(command, contents);

    if (parsed.kind === 'invalid') {
        throw new UsageError(invalidText(parsed.reason, parsed.subject));
    }

    const notices = [...parsed.notices, ...notFollowed(unheeded)];

    return { request: parsed.request, notices, files, output: outputOf(unheeded) };
}
