import { scriptNotice, type ScriptError } from '@mandor/schema';
import {
    SCRIPT_LIMITS,
    clampOutput,
    type RunLimits,
    type ScriptEffect,
    type ScriptRunInput,
    type ScriptSnapshot,
} from '@mandor/script';
import type { NamedSchemas } from '@mandor/validate';

import { sortEntries, type ChainEntry, type ScriptApprovals } from './chain-entries.js';
import { outputOfRun, redactedResult, type ChainLogger, type ChainResult } from './chain-output.js';
import { markedSecretValues, rememberSessionSecrets } from '../secret/session-secrets.js';
import type { ScriptSender } from './run-on-worker.js';
import { namesSigning, type SigningLevels } from './signing-scope.js';
import type { ScriptVariablesPlace } from './script-place-key.js';
import type { ScriptVariables } from './script-variables.js';
import type { ScriptChain, ScriptChainOptions } from './start-script-worker.js';

/** What a script sees, but its `info`: the chain writes that for each script. */
export type ChainSnapshot = Omit<ScriptSnapshot, 'info'>;

export type ChainRun = {
    entries: readonly ChainEntry[];
    snapshot: ChainSnapshot;
    /** The photo the next script starts on, after what this one asked for. */
    advance: (snapshot: ChainSnapshot, effects: readonly ScriptEffect[]) => ChainSnapshot;
    signal: AbortSignal;
    place: ScriptVariablesPlace;
    /**
     * The generation of the place when the work this chain is part of began. Without one, the
     * chain is all of that work.
     */
    generation?: number | undefined;
    /** The names the person marked secret: what a script sets under one never leaves in clear. */
    secretNames: readonly string[];
    /** What `mandor.crypto` resolves against, given what the scripts set so far. */
    signing?: ((set: Readonly<Record<string, string>>) => SigningLevels) | undefined;
    /** Answers a `sendRequest`; without it a script that sends is cut. */
    send?: ScriptSender | undefined;
    /** Reads the models a `jsonSchema` may call by name; asked only for a script that names it. */
    models?: (() => Promise<NamedSchemas>) | undefined;
};

export type ChainDeps = {
    approvals: ScriptApprovals;
    /** Whether the scripts of this machine run; asked once per chain, never from the window. */
    scriptsSwitch: { enabled: () => boolean };
    variables: ScriptVariables;
    /** Where the scripts run: the workers of the app, or a double in a test. */
    startChain: (options: ScriptChainOptions) => ScriptChain;
    logger: ChainLogger;
    limits?: Partial<Record<'chainMs' | 'chainScripts', number>>;
    /** The limits of this run of the app, as the person set them; without it, those of the factory. */
    runLimits?: (() => RunLimits) | undefined;
    /** Starts the clock of the chain with its time; without it, the clock of the runtime. */
    clock?: ((ms: number) => AbortSignal) | undefined;
};

type Ran = Pick<ChainResult, 'effects' | 'logs' | 'tests' | 'error'>;

type Step = {
    run: ChainRun;
    generation: number;
    deps: ChainDeps;
    chain: ScriptChain;
    signal: AbortSignal;
    timeout: AbortSignal;
    /** Read once, when the chain starts: a change in the settings is for the next one. */
    limits: RunLimits;
};

const CANCELLED: ScriptError = { message: 'The run was cancelled', errorName: 'Cancelled' };

function isVar(effect: ScriptEffect): effect is Extract<ScriptEffect, { kind: 'var' }> {
    return effect.kind === 'var';
}

/** The limits that hold now. */
export function limitsOf(deps: Pick<ChainDeps, 'runLimits'>): RunLimits {
    return deps.runLimits?.() ?? SCRIPT_LIMITS;
}

/** The signal that ends the chain once its time is up. */
function clockOf(deps: ChainDeps, ms: number): AbortSignal {
    return deps.clock === undefined ? AbortSignal.timeout(ms) : deps.clock(ms);
}

/** Why a run ended with nothing to keep: its own error, the clock of the chain, or a cancel. */
function endOf(step: Step, error: ScriptError | undefined): ScriptError | undefined {
    if (step.timeout.aborted) {
        const limit = step.limits.chainMs;

        return {
            message: `The scripts ran longer than ${String(limit)} ms`,
            errorName: 'Timeout',
            limit,
        };
    }

    return error ?? (step.signal.aborted ? CANCELLED : undefined);
}

/** The models a script goes with: those of the workspace, when it checks a schema. */
async function modelsFor(run: ChainRun, source: string): Promise<Pick<ScriptRunInput, 'models'>> {
    const models = source.includes('jsonSchema') ? await run.models?.() : undefined;

    return models === undefined || models.size === 0 ? {} : { models: Object.fromEntries(models) };
}

/** Runs one script on the photo; keeps what it set only if it ended clean and nothing moved on. */
async function runOne(step: Step, entry: ChainEntry, snapshot: ChainSnapshot): Promise<Ran> {
    const { run, deps, generation } = step;
    const info = { event: entry.event, name: entry.name };
    const signing = namesSigning(entry.source)
        ? run.signing?.(deps.variables.values(run.place))
        : null;
    const input: ScriptRunInput = {
        event: entry.event,
        source: entry.source,
        snapshot: { ...snapshot, info },
        ...(signing ? { signing } : {}),
        ...(await modelsFor(run, entry.source)),
    };
    const outcome = await step.chain.run(JSON.stringify(input), step.signal);
    const output = clampOutput(outputOfRun(outcome, entry, deps.logger), entry.event, {
        ...SCRIPT_LIMITS,
        ...step.limits,
    });
    const error = endOf(step, output.error);

    // Learnt at once: whatever shows from here on, this script's console too, goes without them.
    rememberSessionSecrets(output.derived ?? []);
    const { logs, tests } = output;

    if (error !== undefined) {
        return { effects: [], logs, tests, error: { ...error, ...info, level: entry.level } };
    }

    const sets = output.effects.filter(isVar);
    const full = deps.variables.apply(run.place, generation, sets) === 'full';
    const note = scriptNotice('variables-full');

    return { effects: output.effects, logs: full ? [...logs, note] : logs, tests };
}

/** Each script in order on the photo the one before left; the first error ends the chain. */
async function runEach(step: Step, runnable: readonly ChainEntry[]): Promise<Ran> {
    const ran: Ran = { effects: [], logs: [], tests: [] };
    let snapshot = step.run.snapshot;

    for (const entry of runnable) {
        const one = await runOne(step, entry, snapshot);

        ran.effects.push(...one.effects);
        ran.logs.push(...one.logs);
        ran.tests.push(...one.tests);

        if (one.error !== undefined) {
            return { ...ran, error: one.error };
        }

        snapshot = step.run.advance(snapshot, one.effects);
    }

    return ran;
}

/** One clock and one chain of workers for every script; the chain lets its workers go at the end. */
async function runAll(
    { run, deps, generation }: Pick<Step, 'run' | 'deps' | 'generation'>,
    runnable: ChainEntry[],
): Promise<Ran> {
    const current = limitsOf(deps);
    const limits = { ...current, chainMs: deps.limits?.chainMs ?? current.chainMs };
    const timeout = clockOf(deps, limits.chainMs);
    const signal = AbortSignal.any([run.signal, timeout]);
    const { runMs, outputBytes } = limits;
    const chain = deps.startChain({ onSend: run.send, runMs, outputBytes });

    try {
        return await runEach({ run, deps, generation, chain, signal, timeout, limits }, runnable);
    } finally {
        chain.close();
    }
}

/** Why nothing of a chain runs, before a worker is asked for: the switch, or too many scripts. */
function refusalOf(deps: ChainDeps, count: number): Omit<ChainResult, 'variables'> | undefined {
    const empty = { effects: [], tests: [], skipped: [], switchedOff: 0 };
    const chainScripts = deps.limits?.chainScripts ?? SCRIPT_LIMITS.chainScripts;

    // The count is all the window needs to say it, once, in the language of the person.
    if (!deps.scriptsSwitch.enabled()) {
        return { ...empty, switchedOff: count, logs: [] };
    }

    if (count > chainScripts) {
        return {
            ...empty,
            logs: [scriptNotice('chain-too-long', { scripts: count, limit: chainScripts })],
        };
    }

    return undefined;
}

/**
 * Runs the scripts of a send in order. The switch of this machine is read here, never taken from
 * the window; a chain over the limit runs nothing; a script nobody approved is skipped and told,
 * and the others run. The whole chain shares one clock, and the first error ends it. What a script
 * set is kept when it ends clean, even if the next one fails. The shape of the request is the
 * caller's: `advance` says what the next script sees.
 */
export async function runChain(run: ChainRun, deps: ChainDeps): Promise<ChainResult> {
    const enabled = run.entries.filter((entry) => entry.enabled !== false);
    // Read before anything waits: what is cleared from here on stays cleared.
    const generation = run.generation ?? deps.variables.generation(run.place);
    const values = (): Record<string, string> => deps.variables.values(run.place);

    if (enabled.length === 0) {
        return redactedResult(
            { effects: [], logs: [], tests: [], skipped: [], switchedOff: 0 },
            values(),
        );
    }

    const refusal = refusalOf(deps, enabled.length);

    if (refusal !== undefined) {
        return redactedResult(refusal, values());
    }

    const sorted = await sortEntries(enabled, run.place, deps.approvals);
    const ran: Ran =
        sorted.runnable.length === 0
            ? { effects: [], logs: [], tests: [] }
            : await runAll({ run, deps, generation }, sorted.runnable);
    const logs = [...sorted.logs, ...ran.logs];
    const set = values();

    // Learnt before the result is hidden: a line of this very chain may print the value.
    rememberSessionSecrets(markedSecretValues(run.secretNames, set));

    return redactedResult({ ...ran, logs, skipped: sorted.skipped, switchedOff: 0 }, set);
}
