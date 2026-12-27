import { relative, sep } from 'node:path';

import type { LoadWarning } from '@mandor/store-fs';

/** A file of a repo that could not be read, as a tool hands it to an agent. */
export type UnreadableFile = { file: string; name?: string; reason: string };

/** Where a parser says it stopped: a line and a column, never text of the file. */
const PLACE = / at line \d+, column \d+$/u;

/**
 * The first line of why a file cannot be read, without what it quotes of the file: a parser
 * follows that line with a frame of the text, and may name a piece of it after a last colon. A
 * value of the file can be a secret somebody left there. The issues of a format name fields.
 */
export function reasonOf(message: string): string {
    const [first = message] = message.split('\n');
    const line = first.replace(/:$/u, '');
    const parts = line.split(': ');

    if (line.startsWith('FormatError: ') || parts.length <= 2) {
        return line;
    }

    return `${parts.slice(0, 2).join(': ')}${PLACE.exec(line)?.[0] ?? ''}`;
}

/** Each file by its place in the repo, with the name it still says and why. */
export function unreadableFiles(root: string, warnings: readonly LoadWarning[]): UnreadableFile[] {
    return warnings.map(({ path, message, name }) => ({
        file: relative(root, path).split(sep).join('/'),
        ...(name === undefined ? {} : { name }),
        reason: reasonOf(message),
    }));
}

/** What could not be read travels with what could, and only when there is something of it. */
export function unreadableField(unreadable: UnreadableFile[]): { unreadable?: UnreadableFile[] } {
    return unreadable.length === 0 ? {} : { unreadable };
}
