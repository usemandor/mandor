import type { ScriptError, ScriptNotice } from '@mandor/schema';
import { loadSchemaChecker, type NamedSchemas } from '@mandor/validate';
import { z } from 'zod';

import {
    scriptRunOutputSchema,
    type ScriptRunInput,
    type ScriptRunOutput,
} from '../contract/script-run.js';
import type { EngineFault, SendLink } from '../contract/worker-message.js';
import { SCRIPT_LIMITS } from '../limits/script-limits.js';

import { withForeignHint } from './foreign-hint.js';
import { parseJson, parseThrown, type LineWindow } from './parse-thrown.js';
import { loadOptionalGuest } from './optional-loader.js';
import { unhandledNotice, unhandledSchema } from './unhandled-notice.js';
import { runSource } from './run-source.js';
import { RESCUE, SCRIPT_FIRST_LINE, scriptSourceOf } from './script-source.js';
import { isOutOfMemory, type RunResult } from './session.js';
import type { WasmModule } from './wasm-module.js';

/**
 * What a run of a script comes to. A script that throws, or that does not finish, is an output
 * with its `error`: the instance is fine. A fault (time, memory, trap) leaves the instance unfit,
 * and then there is no output: whatever the script had written is lost with it. A run that had
 * already ended keeps its output and names the fault beside it.
 */
export type ScriptRunResult =
    | { ok: true; output: ScriptRunOutput; fault?: EngineFault }
    | { ok: false; error: ScriptError; fault: EngineFault };

/**
 * What the guest ends on: the output of the run, with the error still as the text it made and the
 * rejections nobody waited for as it found them.
 */
const guestOutputSchema = scriptRunOutputSchema
    .omit({ error: true })
    .extend({ error: z.string().optional(), unhandled: z.array(unhandledSchema).optional() });

function failed(error: ScriptError): ScriptRunOutput {
    return { effects: [], logs: [], tests: [], error };
}

/**
 * What the guest ended on. A script that caught the error of the memory used up is still a fault:
 * the instance is not fit.
 */
function resultOf(text: string, span: LineWindow, name: string): ScriptRunResult {
    const parsed = guestOutputSchema.safeParse(parseJson(text));

    if (!parsed.success) {
        return {
            ok: true,
            output: failed({
                message: 'The script ended on an output that could not be read',
                errorName: 'OutputInvalid',
            }),
        };
    }

    const { error, unhandled = [], ...output } = parsed.data;
    const notices: ScriptNotice[] = unhandled.map((one) => unhandledNotice(one, span, name));
    const rest = { ...output, logs: [...output.logs, ...notices] };

    if (error === undefined) {
        return { ok: true, output: rest };
    }

    const thrown = parseThrown(error, span);

    return isOutOfMemory(thrown)
        ? { ok: false, error: thrown, fault: 'memory' }
        : { ok: true, output: { ...rest, error: thrown } };
}

function spanOf(input: ScriptRunInput): LineWindow {
    return { offset: SCRIPT_FIRST_LINE - 1, lines: input.source.split('\n').length };
}

/** What an engine run came to, as the result of a script. */
function fromRun(result: RunResult, span: LineWindow, name: string): ScriptRunResult {
    if (result.ok) {
        const read = resultOf(result.value, span, name);

        return result.fault === undefined ? read : { fault: result.fault, ...read };
    }

    return result.fault === undefined
        ? { ok: true, output: failed(result.error) }
        : { ok: false, error: result.error, fault: result.fault };
}

/** The run with what it made out of a secret beside its output, for main to hide. */
function withDerived(run: ScriptRunResult, derived: string[]): ScriptRunResult {
    return run.ok && derived.length > 0 ? { ...run, output: { ...run.output, derived } } : run;
}

/** How a script runs: over what it may send, and for how long. */
export type ScriptRunOptions = {
    /** How main answers a `sendRequest`; without it a `sendRequest` rejects. */
    link?: SendLink | undefined;
    runMs?: number | undefined;
    /** The memory the script may use: that the instance was made with. */
    memoryBytes?: number | undefined;
};

/** The models the script may call by name, as the check of a schema reads them. */
function modelsOf({ models = {} }: ScriptRunInput): { models: NamedSchemas } {
    return { models: new Map(Object.entries(models)) };
}

/**
 * Runs one script with its API and gives back what it did: the effects it asks for, its console,
 * its cases and the error that ended it. The script is the body of an async function: it may
 * `await`, and end with `return`. The line of an error is the one of the script, not of the
 * source the engine runs, and an error with no place in the script has none.
 */
export async function runScript(
    wasm: WasmModule,
    input: ScriptRunInput,
    { link, runMs = SCRIPT_LIMITS.runMs, memoryBytes }: ScriptRunOptions = {},
): Promise<ScriptRunResult> {
    const lines = spanOf(input);
    const optional = await loadOptionalGuest(input.source);
    const extras = optional?.optionalRunOf(input);
    const hosts = extras?.hosts ?? [];
    const options = { lines, rescue: `${RESCUE}()`, link, memoryBytes, hosts, ...modelsOf(input) };

    // The checker of JSON Schema weighs two megabytes: only a script that names jsonSchema loads it.
    if (input.source.includes('jsonSchema')) {
        await loadSchemaChecker();
    }

    const ran = await runSource(wasm, scriptSourceOf(input), runMs, options);
    const read = fromRun(ran, lines, input.snapshot.info.name);
    const run = withDerived(read, extras?.derived() ?? []);

    return run.ok ? { ...run, output: await withForeignHint(run.output, input.source) } : run;
}
