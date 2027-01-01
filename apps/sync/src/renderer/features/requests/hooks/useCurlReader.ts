import { useMessages } from '@mandor/i18n';
import { writeConsole } from '@mandor/shell';
import { useCallback } from 'react';

import { syncBridge } from '../../../app/sync-bridge.js';
import type { ReadCommand } from '../lib/command-fill.js';

/** The command read, or in words why nothing can be filled with it. */
type CurlReading = { parsed: ReadCommand } | { refused: string };

type CurlReader = {
    /** Asks main to read the text. It tells nobody: what to do with a refusal is the caller's. */
    read: (text: string) => Promise<CurlReading>;
    /** Writes to the console what the command said that the request of that name does not keep. */
    tell: (name: string, parsed: ReadCommand) => void;
};

/**
 * Reads a curl or grpcurl command for whoever fills a request with it: the url of a request, the import.
 * No toast on the way: a paste is answered by the request it fills, and what the request cannot
 * keep waits in the console, which is not opened for it.
 */
export function useCurlReader(): CurlReader {
    const errors = useMessages('errors');
    const labels = useMessages('requests');

    const read = useCallback(
        async (text: string): Promise<CurlReading> => {
            try {
                const result = await syncBridge.codegen.fromCurl({ text });

                if (!result.ok) {
                    return { refused: errors(result.error.code) };
                }

                const parse = result.value;

                if (parse.kind === 'invalid') {
                    const subject = parse.subject ?? '';

                    return { refused: labels(`curlInvalid.${parse.reason}`, { subject }) };
                }

                return { parsed: parse };
            } catch {
                return { refused: errors('unknown') };
            }
        },
        [errors, labels],
    );

    const tell = useCallback(
        (name: string, { notices }: ReadCommand) => {
            const lines = notices.map((notice) =>
                labels(`curlNotice.${notice.code}`, { subject: notice.subject ?? '' }),
            );

            if (lines.length > 0) {
                writeConsole([{ level: 'warn', source: name, text: lines.join('\n') }]);
            }
        },
        [labels],
    );

    return { read, tell };
}
