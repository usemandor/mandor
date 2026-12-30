import { resolve } from 'node:path';

import type { CliIo } from '../cli/cli-io.js';
import { EXIT_CODE } from '../cli/exit-code.js';
import { isGivenFile, readGivenFile } from '../cli/read-given-path.js';
import { VALIDATE_USAGE } from '../cli/usage.js';
import { UsageError } from '../cli/usage-error.js';
import { folderReport } from './folder-report.js';
import { folderText } from './folder-text.js';
import { validateOptions } from './validate-options.js';
import { validateText } from './validate-text.js';
import { workspaceFileReport } from './workspace-file-report.js';

/** The options of a run with the one path it was given. */
type Given = ReturnType<typeof validateOptions> & { written: string };

async function fileValidated(io: CliIo, { written, strict, json }: Given): Promise<boolean> {
    const file = await readGivenFile('validate', written, io.signal);

    io.signal.throwIfAborted();

    const report = workspaceFileReport(file.text, strict);

    io.out.write(json ? jsonText(report) : validateText(written, report, io.out));

    return report.valid;
}

async function folderValidated(io: CliIo, { written, strict, json }: Given): Promise<boolean> {
    const folder = resolve(written);
    const report = await folderReport({ folder, written, strict, signal: io.signal });

    io.out.write(json ? jsonText(report) : folderText(written, report, strict, io.out));

    return report.valid;
}

function jsonText(report: unknown): string {
    return `${JSON.stringify(report, null, 2)}\n`;
}

/**
 * `mandor validate`: whether a workspace file meets the format, as the apps read it. Given a
 * folder it checks every workspace file in it and, in one with a `mandor.yaml`, the stored files.
 * It reads that and nothing else: it opens no origin, no secret and no network, and writes
 * nothing. Exits 1 when something has an error; a warning is said and is no failure.
 */
export async function validateCommand(io: CliIo, args: readonly string[]): Promise<number> {
    const options = validateOptions(args);

    if (options.help) {
        io.out.write(VALIDATE_USAGE);

        return EXIT_CODE.passed;
    }

    const [written, ...others] = options.paths;

    if (written === undefined || others.length > 0) {
        throw new UsageError('validate takes one file or folder: what to check.');
    }

    const check = (await isGivenFile('validate', written)) ? fileValidated : folderValidated;
    const valid = await check(io, { ...options, written });

    return valid ? EXIT_CODE.passed : EXIT_CODE.failed;
}
