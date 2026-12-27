import { z } from 'zod';

import type { CliIo } from '../cli/cli-io.js';

/** A write that reached the disk and not the history of its origin. */
const UNSAVED = z.object({ commitError: z.string() });

/**
 * A write git refused is said on stderr too, where whoever only looks at the code would miss it. The
 * code stays green: the files are written, and a repeated create would write them twice.
 */
export function warnUnsaved(io: CliIo, value: unknown): void {
    const unsaved = UNSAVED.safeParse(value);

    if (unsaved.success) {
        const reason = unsaved.data.commitError;

        io.err.write(
            `${io.err.paint('yellow', 'warning')}: written to disk but not saved to the history: ${reason}\n`,
        );
    }
}
