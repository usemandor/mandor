import words from '@mandor/i18n/export-words';
import type { InteropFormat } from '@mandor/interop-core';

import type { CliIo } from '../cli/cli-io.js';
import type { ExportReport } from './export-report.js';

/** Why something does not fit, in the words the window says it with. */
const SENTENCES: Readonly<Record<string, string>> = words.loss;

/** Of what is written in part, the losses worth saying: what the person wrote and is not there. */
const SPOKEN: Readonly<Partial<Record<string, string>>> = {
    operationIdRepeated: 'Written with an operationId from its route',
    operationIdDropped: 'Written without its operationId',
    summaryDropped: 'Written without its summary',
};

/** What did not fit in the document, on stderr: by name from the top down, and why. */
export function tellNotWritten(
    io: CliIo,
    format: InteropFormat,
    { notWritten, partly }: ExportReport,
): void {
    const told = [
        ...notWritten.map((each) => ({ ...each, head: 'Not written' })),
        ...partly.flatMap((each) => {
            const head = SPOKEN[each.why];

            return head === undefined ? [] : [{ ...each, head }];
        }),
    ];

    for (const { head, why, names, more } of told) {
        const rest = more === undefined ? '' : ` and ${String(more)} more`;
        const sentence = (SENTENCES[why] ?? why).replaceAll('{{format}}', format.label);

        io.err.write(`${head}: ${names.join(', ')}${rest}. ${sentence}.\n`);
    }
}
