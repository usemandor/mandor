import words from '@mandor/i18n/export-words';
import type { InteropFormat } from '@mandor/interop-core';

import type { CliIo } from '../cli/cli-io.js';
import type { ExportReport } from './export-report.js';

/** Why something does not fit, in the words the window says it with. */
const SENTENCES: Readonly<Record<string, string>> = words.loss;

/** What did not fit in the document, on stderr: by name from the top down, and why. */
export function tellNotWritten(
    io: CliIo,
    format: InteropFormat,
    { notWritten }: ExportReport,
): void {
    for (const { why, names, more } of notWritten) {
        const rest = more === undefined ? '' : ` and ${String(more)} more`;
        const sentence = (SENTENCES[why] ?? why).replaceAll('{{format}}', format.label);

        io.err.write(`Not written: ${names.join(', ')}${rest}. ${sentence}.\n`);
    }
}
