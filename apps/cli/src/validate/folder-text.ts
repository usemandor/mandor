import { join } from 'node:path';

import type { Output } from '../cli/cli-io.js';
import type { FolderReport } from './folder-report.js';
import { validateText } from './validate-text.js';

/**
 * The report of a folder as a person reads it: that of each workspace file, each stored file
 * that cannot be read with why, and what the folder comes to.
 */
export function folderText(written: string, report: FolderReport, out: Output): string {
    const files = report.files.map((each) => validateText(join(written, each.file), each, out));
    const unreadable = report.unreadable.map(({ file, reason }) => {
        const place = out.paint('dim', join(written, file));

        return `${place}  ${out.paint('red', 'error')}  ${reason}\n`;
    });
    const verdict = report.valid ? 'is valid.' : 'has errors.';

    return `${[...files, ...unreadable].join('')}${written} ${verdict}\n`;
}
