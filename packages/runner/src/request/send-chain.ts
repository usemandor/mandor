import type { ChainLog } from '@mandor/schema';

import { answerRedactor } from '../secret/redact-message.js';
import { type ChainDeps, type ChainRun, runChain } from '../script/run-chain.js';
import type { ChainEntry } from '../script/chain-entries.js';
import type { ChainResult } from '../script/chain-output.js';
import type { NetworkFor } from '../network/network-for.js';
import { newScriptSender } from '../script/script-send.js';
import type { ScriptVariablesPlace } from '../script/script-place-key.js';
import type { ScriptVariables } from '../script/script-variables.js';

/** What one chain of scripts of a send asks of whoever sends, whichever its phase. */
export type ChainScripts = {
    /** What this machine approved, whether scripts run at all, and the workers they run in. */
    scripts: Pick<ChainDeps, 'approvals' | 'scriptsSwitch' | 'startChain' | 'runLimits'>;
    /** What scripts set: the values of the window in the app, those of one run in the CLI. */
    scriptVariables: ScriptVariables;
    logger: ChainDeps['logger'];
    /** How a `sendRequest` of a script reaches the network. */
    networkFor: NetworkFor;
};

/** The scripts of one event of a send, in the order they run, and what does not run of them. */
export type RequestScriptList = {
    entries: ChainEntry[];
    /** A level whose file could not be read: none of its scripts ran, and the console says so. */
    logs: ChainLog[];
};

/** What the scripts of one phase of a send said, for the window, whatever came of them. */
export type ScriptsOutput = ChainResult;

/**
 * What both chains of one send share: where they write what they set, the generation of that place
 * when the send began, and what cuts them. A place cleared while the send flies stays cleared.
 */
export type SendRun = { place: ScriptVariablesPlace; generation: number; signal: AbortSignal };

/** One chain of a send: its scripts, the photo the first one starts on, and how the photo moves. */
type SendChain = SendRun &
    Pick<ChainRun, 'snapshot' | 'advance' | 'secretNames'> & {
        list: RequestScriptList;
    };

type ScriptEffect = ChainResult['effects'][number];

function isVar(effect: ScriptEffect): effect is Extract<ScriptEffect, { kind: 'var' }> {
    return effect.kind === 'var';
}

/** The values the effects of a script set; the last one of a name wins. */
export function varsOf(effects: readonly ScriptEffect[]): Record<string, string> {
    return Object.fromEntries(effects.filter(isVar).map(({ name, value }) => [name, value]));
}

/** Runs one chain of a send, with what does not run of it told beside what ran. */
export async function runSendChain(deps: ChainScripts, chain: SendChain): Promise<ScriptsOutput> {
    const { list, ...run } = chain;
    const output = await runChain(
        {
            ...run,
            entries: list.entries,
            // The secrets of this moment come out of every answer, a secret learnt half way too.
            send: newScriptSender({
                networkFor: deps.networkFor,
                hide: (text) => answerRedactor()(text),
            }),
        },
        { ...deps.scripts, variables: deps.scriptVariables, logger: deps.logger },
    );

    return { ...output, logs: [...list.logs, ...output.logs] };
}
