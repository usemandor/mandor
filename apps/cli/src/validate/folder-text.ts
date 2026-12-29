import { join } from 'node:path';

import type { Output } from '../cli/cli-io.js';
import type { FolderReport } from './folder-report.js';
import { validateText } from './validate-text.js';

/** How a finding that only `--strict` makes an error is called. */
function severityOf(strict: boolean, out: Output): string {
    return strict ? out.paint('red', 'error') : out.paint('yellow', 'warning');
}

/** Each call to a model that is not there, with the file and the place that write it. */
function missingLines(
    written: string,
    { missingModels }: FolderReport,
    strict: boolean,
    out: Output,
): string[] {
    const severity = severityOf(strict, out);

    return missingModels.map(({ file, at, name, similar }) => {
        const place = out.paint('dim', join(written, file));
        const meant = similar === undefined ? '' : ` Did you mean "${similar}"?`;

        return `${place}  ${severity}  ${at}  No model is named "${name}".${meant}\n`;
    });
}

/** Each call to a shared response that is not there, with its request. */
function danglingLines(
    { missingResponses = [] }: FolderReport,
    strict: boolean,
    out: Output,
): string[] {
    const severity = severityOf(strict, out);

    return missingResponses.map(({ item, at, name, similar }) => {
        const meant = similar === undefined ? '' : ` Did you mean "${similar}"?`;

        return `${out.paint('dim', item)}  ${severity}  ${at}  No response is named "${name}".${meant}\n`;
    });
}

/** Each example that does not meet its schema, with its request and every field that says so. */
function brokenLines({ brokenExamples }: FolderReport, strict: boolean, out: Output): string[] {
    const severity = severityOf(strict, out);

    return brokenExamples.map(({ item, at, differences, more = 0 }) => {
        const fields = differences
            .map(({ field, expected, got }) => `${field}: expected ${expected}, got ${got}`)
            .join('; ');
        const rest = more === 0 ? '' : ` (and ${String(more)} more)`;

        return `${out.paint('dim', item)}  ${severity}  ${at}  ${fields}${rest}\n`;
    });
}

/**
 * The report of a folder as a person reads it: that of each workspace file, each stored file
 * that cannot be read with why, each call to a model or a shared response that is not there, each
 * example that does not meet its schema, and what the folder comes to. `strict` paints the
 * warnings as errors.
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
    const broken = [...danglingLines(report, strict, out), ...brokenLines(report, strict, out)];
    const verdict = report.valid ? 'is valid.' : 'has errors.';

    return `${[...files, ...unreadable, ...missing, ...broken].join('')}${written} ${verdict}\n`;
}
