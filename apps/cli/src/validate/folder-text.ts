import { join } from 'node:path';

import type { Output } from '../cli/cli-io.js';
import type { FolderReport } from './folder-report.js';
import { validateText } from './validate-text.js';

/** Each call to a model that is not there, with the file and the place that write it. */
function missingLines(
    written: string,
    { missingModels }: FolderReport,
    strict: boolean,
    out: Output,
): string[] {
    const severity = strict ? out.paint('red', 'error') : out.paint('yellow', 'warning');

    return missingModels.map(({ file, at, name, similar }) => {
        const place = out.paint('dim', join(written, file));
        const meant = similar === undefined ? '' : ` Did you mean "${similar}"?`;

        return `${place}  ${severity}  ${at}  No model is named "${name}".${meant}\n`;
    });
}

/**
 * The report of a folder as a person reads it: that of each workspace file, each stored file
 * that cannot be read with why, each call to a model that is not there, and what the folder
 * comes to. `strict` paints those calls as the errors they then are.
 */
export function folderText(
    written: string,
    report: FolderReport,
    strict: boolean,
    out: Output,
): string {
    const files = report.files.map((each) => validateText(join(written, each.file), each, out));
    const unreadable = report.unreadable.map(({ file, reason }) => {
        const place = out.paint('dim', join(written, file));

        return `${place}  ${out.paint('red', 'error')}  ${reason}\n`;
    });
    const missing = missingLines(written, report, strict, out);
    const verdict = report.valid ? 'is valid.' : 'has errors.';

    return `${[...files, ...unreadable, ...missing].join('')}${written} ${verdict}\n`;
}
