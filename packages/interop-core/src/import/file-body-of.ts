import { degradation, type Degradation } from '../resource/degradation.js';
import { fileRefsOf, type NamedFile } from '../workspace/without-files.js';

import type { BodyMapping, FormRow } from './form-body-of.js';

/** The name of the file a document named, without where it was: what the advice says. */
function fileNameOf(source: string): string {
    return source.replace(/^.*[\\/]/su, '');
}

/**
 * The row of a form that sends a file: the field alone, with no file, since each person chooses
 * their own in the app. The advice names the file the document had; `kept` is what the row
 * already gave up.
 */
export function fileRowOf(
    row: {
        key: string;
        source: string;
        enabled: boolean;
        description?: string | undefined;
        contentType?: string | undefined;
    },
    kept: readonly Degradation[],
): FormRow {
    const name = fileNameOf(row.source);
    const advice = name === '' ? [] : [degradation('fileFieldToCopy', { name, key: row.key })];

    return {
        field: {
            key: row.key,
            value: '',
            enabled: row.enabled,
            kind: 'file',
            ...(row.description === undefined ? {} : { description: row.description }),
            ...(row.contentType === undefined ? {} : { contentType: row.contentType }),
        },
        degradations: [...kept, ...advice],
    };
}

/** A body that sends one file: the kind of body alone, with no file. */
export function binaryBodyOf(source: string): BodyMapping {
    const name = fileNameOf(source);
    const advice = name === '' ? [] : [degradation('fileToCopy', { name })];

    return { body: { type: 'binary', file: '' }, degradations: advice };
}

function adviceOf({ file, key }: NamedFile): Degradation {
    const name = fileNameOf(file);

    return key === undefined
        ? degradation('fileToCopy', { name })
        : degradation('fileFieldToCopy', { name, key });
}

/**
 * The advice for each file a request of an older version named, which stays behind: once each,
 * though its examples name it again.
 */
export function filesLeftBehind(request: Record<string, unknown>): Degradation[] {
    const notes = fileRefsOf(request).map(adviceOf);

    return [...new Map(notes.map((note) => [JSON.stringify(note), note])).values()];
}
