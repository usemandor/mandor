import type { CliIo } from '../../../src/cli/cli-io.js';
import { runMandor } from '../../../src/cli/run-mandor.js';
import { captured, testIo } from './test-io.js';

/** What one `mandor tool` did: the code it left and what it wrote on each stream. */
export type ToolRun = { code: number; out: string; err: string };

/** Runs `mandor tool <args>` as the program does, over the origins remembered under `appData`. */
export async function runTool(
    appData: string,
    args: readonly string[],
    fields: Partial<CliIo> = {},
): Promise<ToolRun> {
    const out = captured();
    const err = captured();
    const { io } = testIo(['tool', ...args], { appData, out, err, ...fields });
    const code = await runMandor(io);

    return { code, out: out.text(), err: err.text() };
}
