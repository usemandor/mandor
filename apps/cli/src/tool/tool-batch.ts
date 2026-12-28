import { createReadStream } from 'node:fs';
import { resolve } from 'node:path';
import type { Readable } from 'node:stream';

import { everyTurnOver } from '@mandor/store-fs';
import { z } from 'zod';

import type { CliIo } from '../cli/cli-io.js';
import { EXIT_CODE } from '../cli/exit-code.js';
import { linesOf } from '../cli/lines-of.js';
import { assertGivenFile } from '../cli/read-given-path.js';
import { UsageError } from '../cli/usage-error.js';
import type { McpContext } from '../mcp/mcp-context.js';
import { saveBatch } from '../repos/save-batch.js';
import { startWriteBatch, type WriteBatch } from '../repos/write-batch.js';
import { exitCodeOf } from './exit-code-of.js';
import { type ListedTool, runnableTool } from './tool-catalog.js';
import type { BatchAsk } from './tool-options.js';
import type { TellProgress } from './tool-progress.js';
import { startToolSession, type ToolSession } from './tool-session.js';
import { warnUnsaved } from './unsaved-warning.js';

const CALL = z.strictObject({
    tool: z.string(),
    input: z.record(z.string(), z.unknown()).default({}),
});

/** What one line is told: what its tool answered, or why it did not do it. */
type Told = { ok: true; value: unknown } | { ok: false; error: string };

type Outcome = { told: Told; code: number };

/** What running a line needs: the one session of the batch and the tools it lists. */
type Batch = {
    context: McpContext;
    session: ToolSession;
    tools: readonly ListedTool[];
    tell: TellProgress | undefined;
};

/** How the batch has gone so far: the last line that ran, and the code of the first that failed. */
type Progress = { ran: number; code: number };

function unmet(error: string): Outcome {
    return { told: { ok: false, error }, code: EXIT_CODE.usage };
}

/** The call a line writes, or why it writes none. */
function callOf(line: string): z.infer<typeof CALL> | string {
    let value: unknown;

    try {
        value = JSON.parse(line);
    } catch (error) {
        return `The line is not JSON: ${error instanceof Error ? error.message : String(error)}`;
    }

    const call = CALL.safeParse(value);

    return call.success ? call.data : 'A line is {"tool": "<name>", "input": {…}}.';
}

/** Runs the call of one line. What keeps it from running fails that line and no other. */
async function outcomeOf({ session, tools, tell }: Batch, line: string): Promise<Outcome> {
    const call = callOf(line);

    if (typeof call === 'string') {
        return unmet(call);
    }

    try {
        runnableTool(tools, call.tool);
    } catch (error) {
        if (!(error instanceof UsageError)) {
            throw error;
        }

        return unmet(error.message);
    }

    const answer = await session.call(call.tool, call.input, tell);
    const code = exitCodeOf(answer);

    return answer.refused
        ? { told: { ok: false, error: answer.text }, code }
        : { told: { ok: true, value: JSON.parse(answer.text) as unknown }, code };
}

/** A call cut by Ctrl+C that could not answer: it is told as cut, not as a line that failed. */
function cutShort(signal: AbortSignal, { told }: Outcome): boolean {
    return signal.aborted && !told.ok;
}

async function runLines(
    batch: Batch,
    ask: BatchAsk,
    input: Readable,
    progress: Progress,
): Promise<void> {
    const { io } = batch.context;
    let number = 0;

    for await (const written of linesOf(input, io.signal)) {
        // What Windows writes may open with a byte order mark, which is no JSON.
        const line = written.replace(/^\uFEFF/u, '').trim();

        number += 1;

        if (io.signal.aborted) {
            return;
        }

        if (line === '') {
            continue;
        }

        const outcome = await outcomeOf(batch, line);

        progress.ran = number;

        if (cutShort(io.signal, outcome)) {
            return;
        }

        io.out.write(`${JSON.stringify({ line: number, ...outcome.told })}\n`);
        warnUnsaved(io, outcome.told.ok ? outcome.told.value : null);
        progress.code ||= outcome.code;

        if (ask.stopOnError && outcome.code !== EXIT_CODE.passed) {
            return;
        }
    }
}

async function inputOf(io: CliIo, { source }: BatchAsk): Promise<Readable> {
    if (source === '-') {
        return io.stdinStream();
    }

    await assertGivenFile('mandor tool --batch', source);

    return createReadStream(resolve(source));
}

/** How a batch cut by Ctrl+C ends: where it stopped, so what is left can be sent again. */
function cancelled(io: CliIo, { ran }: Progress): number {
    const where = ran === 0 ? 'no line ran' : `at line ${String(ran)}: no later line ran`;

    io.err.write(`Cancelled ${where}.\n`);

    return EXIT_CODE.cancelled;
}

/** Saves what the lines wrote, once an origin, however the batch ended. */
async function saveWrites(io: CliIo, batch: WriteBatch): Promise<void> {
    for (const refusal of await saveBatch(batch)) {
        warnUnsaved(io, { commitError: refusal });
    }
}

/**
 * `mandor tool --batch`: one call a line, in order, over one server, each answered by one line of
 * JSON as soon as it is done. A line that fails leaves the others to run, unless told otherwise.
 * What they write is saved in the history of its origin once, when the batch ends.
 */
export async function toolBatch(
    context: McpContext,
    ask: BatchAsk,
    tools: readonly ListedTool[],
    tell: TellProgress | undefined,
): Promise<number> {
    const { io } = context;
    const input = await inputOf(io, ask);
    const batch = startWriteBatch();
    const session = await startToolSession({ ...context, batch });
    const progress: Progress = { ran: 0, code: EXIT_CODE.passed };

    try {
        await runLines({ context, session, tools, tell }, ask, input, progress);
    } catch (error) {
        // The read of a stream cut while it waits for more ends as cut.
        if (!io.signal.aborted) {
            throw error;
        }
    } finally {
        await session.close();
        await everyTurnOver();
        await saveWrites(io, batch);
    }

    return io.signal.aborted ? cancelled(io, progress) : progress.code;
}
