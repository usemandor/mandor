import { everyTurnOver } from '@mandor/store-fs';
import { z } from 'zod';

import type { CliIo } from '../cli/cli-io.js';
import { EXIT_CODE } from '../cli/exit-code.js';
import { UsageError } from '../cli/usage-error.js';
import type { McpContext } from '../mcp/mcp-context.js';
import { hasOrigin } from '../repos/known-repos.js';
import { namedTool, toolCatalog, type ListedTool } from './tool-catalog.js';
import { toolHelp } from './tool-help.js';
import { toolInput } from './tool-input.js';
import { toolList } from './tool-list.js';
import { type ToolOptions, toolOptions } from './tool-options.js';
import { startToolSession, type ToolAnswer } from './tool-session.js';
import { TOOL_USAGE } from './tool-usage.js';

/** How the server of the SDK opens the refusal of an input its schema does not take. */
const INVALID_INPUT = 'Input validation error';

/** A run that answers this did not go well, however well the tool did its part. */
const RED = z.object({ passed: z.literal(false) });

/** A write that reached the disk and not the history of its origin. */
const UNSAVED = z.object({ commitError: z.string() });

/** What is written for a tool named without running it, or for none. */
function described(io: CliIo, options: ToolOptions, tools: readonly ListedTool[]): number {
    const tool = options.name === null ? null : namedTool(tools, options.name);

    if (options.json) {
        io.out.write(`${JSON.stringify(tool ?? tools)}\n`);

        return EXIT_CODE.passed;
    }

    if (tool !== null) {
        io.out.write(toolHelp(tool, io.out.columns()));

        return EXIT_CODE.passed;
    }

    io.out.write(options.help ? TOOL_USAGE : toolList(tools));

    return EXIT_CODE.passed;
}

/** Why a tool did not do it, on stderr, and the code that says of what kind the reason is. */
function refusal(io: CliIo, options: ToolOptions, { text }: ToolAnswer): number {
    const unmet = text.startsWith(INVALID_INPUT);
    const unwritten =
        unmet && options.input.kind === 'none'
            ? '\nNo JSON was handed: write it as an argument, with --input <file>, or "-" to read stdin.'
            : '';

    io.err.write(`${io.err.paint('red', 'error')}: ${text}${unwritten}\n`);

    return unmet ? EXIT_CODE.usage : EXIT_CODE.refused;
}

/**
 * A write git refused is said on stderr too, where whoever only looks at the code would miss it. The
 * code stays green: the files are written, and a repeated create would write them twice.
 */
function warnUnsaved(io: CliIo, value: unknown): void {
    const unsaved = UNSAVED.safeParse(value);

    if (unsaved.success) {
        const reason = unsaved.data.commitError;

        io.err.write(
            `${io.err.paint('yellow', 'warning')}: written to disk but not saved to the history: ${reason}\n`,
        );
    }
}

/** The answer on stdout, indented for a person, and whether what it tells of passed. */
function answered(io: CliIo, options: ToolOptions, { text }: ToolAnswer): number {
    const value: unknown = JSON.parse(text);
    const indented = io.out.live && !options.json;

    io.out.write(`${indented ? JSON.stringify(value, null, 2) : text}\n`);
    warnUnsaved(io, value);

    return RED.safeParse(value).success ? EXIT_CODE.failed : EXIT_CODE.passed;
}

/** What a tool cut by Ctrl+C still had to tell, when it answered; the run ends as cut. */
function cut(io: CliIo, options: ToolOptions, answer: ToolAnswer, name: string): number {
    if (answer.refused) {
        io.err.write(`Cancelled: ${name} was cut before it answered.\n`);
    } else {
        answered(io, options, answer);
    }

    return EXIT_CODE.cancelled;
}

/** Runs the one tool named; a cut of Ctrl+C is waited for, so nothing it opened is left behind. */
async function called(context: McpContext, options: ToolOptions, name: string): Promise<number> {
    const { io } = context;
    const input = await toolInput(io, options.input);

    io.signal.throwIfAborted();
    const session = await startToolSession(context);
    const answer = await session.call(name, input);

    await session.close();
    await everyTurnOver();

    if (io.signal.aborted) {
        return cut(io, options, answer, name);
    }

    return answer.refused ? refusal(io, options, answer) : answered(io, options, answer);
}

/**
 * A tool the command as written cannot run is told apart from one that is not there: the first
 * is told the flag it needs.
 */
function runnable(tools: readonly ListedTool[], name: string): string {
    const { requires } = namedTool(tools, name);

    if (requires !== null) {
        throw new UsageError(`${name} needs ${requires}: add it to this command.`);
    }

    return name;
}

/**
 * `mandor tool`: any tool of `mandor mcp`, run once from the command line. The server is the
 * same one, started with the same flags over the same repos, so a tool it gains is here too.
 */
export async function toolCommand(io: CliIo, args: readonly string[]): Promise<number> {
    const options = toolOptions(args);
    const { repos, origin, allow, name, help } = options;
    const context = { io, repos, origin, allow, ended: io.signal };

    if (help && name === null && !options.json) {
        io.out.write(TOOL_USAGE);

        return EXIT_CODE.passed;
    }

    await hasOrigin({ appData: io.appData, apps: ['request', 'realtime'], repos, origin });
    const tools = await toolCatalog(context);

    if (name === null || help) {
        return described(io, options, tools);
    }

    return called(context, options, runnable(tools, name));
}
