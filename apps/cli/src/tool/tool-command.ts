import { everyTurnOver } from '@mandor/store-fs';

import type { CliIo } from '../cli/cli-io.js';
import { EXIT_CODE } from '../cli/exit-code.js';
import type { McpContext } from '../mcp/mcp-context.js';
import { hasOrigin } from '../repos/known-repos.js';
import { exitCodeOf } from './exit-code-of.js';
import { toolBatch } from './tool-batch.js';
import { namedTool, runnableTool, toolCatalog, type ListedTool } from './tool-catalog.js';
import { toolHelp } from './tool-help.js';
import { toolInput } from './tool-input.js';
import { toolList } from './tool-list.js';
import { type ToolOptions, toolOptions } from './tool-options.js';
import { toolProgress } from './tool-progress.js';
import { startToolSession, type ToolAnswer } from './tool-session.js';
import { TOOL_USAGE } from './tool-usage.js';
import { warnUnsaved } from './unsaved-warning.js';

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
function refusal(io: CliIo, options: ToolOptions, answer: ToolAnswer): number {
    const code = exitCodeOf(answer);
    const unwritten =
        code === EXIT_CODE.usage && options.input.kind === 'none'
            ? '\nNo JSON was handed: write it as an argument, with --input <file>, or "-" to read stdin.'
            : '';

    io.err.write(`${io.err.paint('red', 'error')}: ${answer.text}${unwritten}\n`);

    return code;
}

/** The answer on stdout, indented for a person, and whether what it tells of passed. */
function answered(io: CliIo, options: ToolOptions, answer: ToolAnswer): number {
    const indented = io.out.live && !options.json;
    const told = indented ? JSON.stringify(JSON.parse(answer.text), null, 2) : answer.text;

    io.out.write(`${told}\n`);
    warnUnsaved(io, JSON.parse(answer.text));

    return exitCodeOf(answer);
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
    const answer = await session.call(name, input, toolProgress(io, options.json));

    await session.close();
    await everyTurnOver();

    if (io.signal.aborted) {
        return cut(io, options, answer, name);
    }

    return answer.refused ? refusal(io, options, answer) : answered(io, options, answer);
}

/**
 * `mandor tool`: any tool of `mandor mcp`, run once from the command line. The server is the
 * same one, started with the same flags over the same repos, so a tool it gains is here too.
 */
export async function toolCommand(io: CliIo, args: readonly string[]): Promise<number> {
    const options = toolOptions(args);
    const { repos, origin, app, allow, name, help } = options;
    const context = { io, repos, origin, app, allow, ended: io.signal };

    if (help && name === null && !options.json) {
        io.out.write(TOOL_USAGE);

        return EXIT_CODE.passed;
    }

    await hasOrigin({ appData: io.appData, apps: ['request', 'realtime'], repos, origin });
    const tools = await toolCatalog(context);

    if (options.batch !== null && !help) {
        return toolBatch(context, options.batch, tools, toolProgress(io, options.json));
    }

    if (name === null || help) {
        return described(io, options, tools);
    }

    return called(context, options, runnableTool(tools, name));
}
