import { redactedText } from '@mandor/runner';

import { exportCommand } from '../export/export-command.js';
import { importCommand } from '../import/import-command.js';
import { initCommand } from '../init/init-command.js';
import { listCommand } from '../list/list-command.js';
import { mcpCommand } from '../mcp/mcp-command.js';
import { runCommand } from '../run/run-command.js';
import { curlPrintCommand } from '../send/curl-print-command.js';
import { sendCommand } from '../send/send-command.js';
import { schemaCommand } from '../validate/schema-command.js';
import { validateCommand } from '../validate/validate-command.js';
import type { CliIo } from './cli-io.js';
import { EXIT_CODE } from './exit-code.js';
import { MAIN_USAGE } from './usage.js';
import { UsageError } from './usage-error.js';

type Command = (io: CliIo, args: readonly string[]) => Promise<number>;

/** What it takes to speak to the server in this process loads with `tool`, and no other command. */
async function toolCommand(io: CliIo, args: readonly string[]): Promise<number> {
    const tool = await import('../tool/tool-command.js');

    return tool.toolCommand(io, args);
}

function help(io: CliIo): number {
    io.out.write(MAIN_USAGE);

    return EXIT_CODE.passed;
}

function version(io: CliIo): number {
    io.out.write(`${io.version}\n`);

    return EXIT_CODE.passed;
}

const COMMANDS = new Map<string, Command>([
    ['init', initCommand],
    ['run', runCommand],
    ['send', sendCommand],
    ['curl', curlPrintCommand],
    ['ls', listCommand],
    ['import', importCommand],
    ['export', exportCommand],
    ['mcp', mcpCommand],
    ['tool', toolCommand],
    ['validate', validateCommand],
    ['schema', schemaCommand],
]);

const FLAGS = new Map<string, (io: CliIo) => number>([
    ['--help', help],
    ['-h', help],
    ['--version', version],
    ['-v', version],
]);

async function dispatch(io: CliIo): Promise<number> {
    const [name, ...args] = io.argv;

    if (name === undefined) {
        io.err.write(MAIN_USAGE);

        return EXIT_CODE.usage;
    }

    const flag = FLAGS.get(name);
    const command = COMMANDS.get(name);

    if (flag !== undefined) {
        return flag(io);
    }

    if (command === undefined) {
        throw new UsageError(`Unknown command "${name}".`);
    }

    return command(io, args);
}

/** Where a command written wrong points next: the help of its command, or the list of them. */
function hintOf(name: string | undefined): string {
    if (name !== undefined && COMMANDS.has(name)) {
        return `Run "mandor ${name} --help" for its options.`;
    }

    return 'Run "mandor --help" for the commands.';
}

/**
 * Whether the command stopped because Ctrl+C or SIGTERM cut it. A command checks the signal only
 * before it writes, and once it writes it finishes: cut, it has written nothing.
 */
function isCut(error: unknown, io: CliIo): boolean {
    return io.signal.aborted && error instanceof DOMException && error.name === 'AbortError';
}

/** Tells what stopped the command, with no secret in it, and answers the code it exits with. */
function failed(error: unknown, io: CliIo): number {
    const message = redactedText(error instanceof Error ? error.message : String(error));

    if (isCut(error, io)) {
        io.err.write('Cancelled: nothing was written.\n');

        return EXIT_CODE.cancelled;
    }

    io.err.write(`${io.err.paint('red', 'error')}: ${message}\n`);

    if (!(error instanceof UsageError)) {
        return EXIT_CODE.failed;
    }

    io.err.write(`${hintOf(io.argv[0])}\n`);

    return EXIT_CODE.usage;
}

/** Runs the command the arguments name and answers the code the process exits with. */
export async function runMandor(io: CliIo): Promise<number> {
    try {
        return await dispatch(io);
    } catch (error) {
        return failed(error, io);
    }
}
