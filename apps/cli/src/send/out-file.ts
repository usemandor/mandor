import { copyFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

import type { ArrivedBody } from '@mandor/runner';

/** What became of `--out`: where the body went, or why it could not be written. */
export type OutResult = { written: string } | { failed: string } | null;

export type OutFile = {
    onBody: (body: ArrivedBody) => Promise<void>;
    /** Once the send is over: an answer with no body leaves an empty file. */
    close: (answered: boolean) => Promise<OutResult>;
};

function bytesInto(target: string, body: ArrivedBody): Promise<void> {
    if ('file' in body) {
        return copyFile(body.file, target);
    }

    return writeFile(target, body.bytes);
}

/** Writes the body as it arrived. A file that cannot be written is told: the send was made. */
export function outFile(path: string): OutFile {
    const target = resolve(path);
    let result: OutResult = null;

    async function write(work: Promise<void>): Promise<void> {
        try {
            await work;
            result = { written: target };
        } catch (error) {
            const why = error instanceof Error ? error.message : String(error);

            result = { failed: `The body could not be written to "${path}": ${why}` };
        }
    }

    return {
        onBody: (body) => write(bytesInto(target, body)),
        close: async (answered) => {
            if (answered && result === null) {
                await write(writeFile(target, ''));
            }

            return result;
        },
    };
}
