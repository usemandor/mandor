import {
    FormatInputError,
    soleTextFault,
    type InteropFile,
    type InteropFormat,
    type InteropRead,
    type InteropScope,
} from '@mandor/interop-core';

import { readGivenPath } from '../cli/read-given-path.js';
import { UsageError } from '../cli/usage-error.js';

/** A document read: the format that recognized its files, and what it holds. */
export type ImportDocument = { format: InteropFormat; read: InteropRead };

/** What a document is read as: the formats of one app, its name and the door it comes in by. */
export type ReadAs = { formats: readonly InteropFormat[]; app: string; scope: InteropScope };

/** A new workspace takes any format of its app; a collection, those that cover one. */
function takes(format: InteropFormat, scope: InteropScope): boolean {
    return scope === 'workspace' || format.scopes.includes(scope);
}

function labelsOf({ formats, scope }: ReadAs): string {
    return formats
        .filter((format) => takes(format, scope))
        .map(({ label }) => label)
        .join(', ');
}

/** A file that is cut or broken is told as such, with its line, as the window tells it. */
function assertReadable(files: readonly InteropFile[]): void {
    const fault = soleTextFault(files);

    if (fault === undefined) {
        return;
    }

    const said = fault.cut ? 'is cut off' : 'has an error';
    const name = files[0]?.path ?? '';

    throw new Error(
        `The document cannot be imported: ${name} ${said} at line ${String(fault.line)} (${fault.syntax.toUpperCase()}).`,
    );
}

/**
 * The first format of the app that recognizes the files, in the order the app asks them: the
 * same answer the window gives. A format that only makes whole workspaces is told by its name.
 */
export function formatOf(files: readonly InteropFile[], as: ReadAs): InteropFormat {
    const format = as.formats.find((listed) => listed.sniff(files));

    if (format === undefined) {
        assertReadable(files);

        throw new UsageError(`${as.app} imports none of this. It imports ${labelsOf(as)}.`);
    }

    if (!takes(format, as.scope)) {
        throw new UsageError(
            `A ${format.label} document makes a workspace of its own: import it in ${as.app}, or into a new workspace (--new-workspace, or newWorkspace from an agent).`,
        );
    }

    return format;
}

/** A document its format refuses is no command written wrong: it says every problem it found. */
async function readWith(
    format: InteropFormat,
    files: readonly InteropFile[],
    scope: InteropScope,
): Promise<InteropRead> {
    const codec = await format.load();

    try {
        return await codec.read(files, scope);
    } catch (error) {
        assertReadable(files);

        if (error instanceof FormatInputError) {
            throw new Error(
                `The ${format.label} document cannot be imported:\n  ${error.problems.join('\n  ')}`,
                { cause: error },
            );
        }

        throw error;
    }
}

/**
 * The files and folders handed on the command line, as those of one document: a folder is all it
 * holds, as when it is picked in the window.
 */
export async function givenFiles(
    paths: readonly string[],
    signal: AbortSignal,
): Promise<InteropFile[]> {
    if (paths.length === 0) {
        throw new UsageError('import takes the file, or the folder, of the document to import.');
    }

    return (await Promise.all(paths.map((path) => readGivenPath('import', path, signal)))).flat();
}

/** Reads the files as one document. The parser loads only now. */
export async function readDocument(
    files: readonly InteropFile[],
    as: ReadAs,
): Promise<ImportDocument> {
    const format = formatOf(files, as);

    return { format, read: await readWith(format, files, as.scope) };
}

/** The document at some paths, as one for a collection of a workspace of `app`. */
export async function importDocument(
    paths: readonly string[],
    formats: readonly InteropFormat[],
    app: string,
    signal: AbortSignal,
): Promise<ImportDocument> {
    return readDocument(await givenFiles(paths, signal), { formats, app, scope: 'collection' });
}
