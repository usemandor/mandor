import {
    type EnvironmentPlace,
    type EnvironmentScope,
    environmentScope,
} from '../environment/environment-scope.js';
import type { NetworkFor } from '../network/network-for.js';
import type { ChainEntry } from '../script/chain-entries.js';
import { chainFailure } from '../script/chain-failure.js';
import type { ChainResult } from '../script/chain-output.js';
import { chainSenderOf } from '../script/chain-sender.js';
import { type ChainDeps, type ChainSnapshot, runChain } from '../script/run-chain.js';
import type { ScriptVariablesPlace } from '../script/script-place-key.js';
import type { ScriptVariables } from '../script/script-variables.js';
import { scriptPlaceOf } from '../script/script-place.js';
import { variableSnapshot } from '../script/variable-snapshot.js';
import { signingScopeOf } from '../script/signing-scope.js';
import { success, type ErrorCode, type Result, type WsOpenRequest } from '@mandor/ipc';
import { scriptNotice } from '@mandor/schema';
import { readModelSchemas } from '@mandor/store-fs';

import {
    applyConnectionEffects,
    handshakePhoto,
    untouched,
    type AppliedTemplate,
    type ConnectionTemplate,
} from './connection-effects.js';

/** What the scripts of a connection ask of whoever opens it. */
export type ConnectionScriptDeps = {
    /** What was approved, whether scripts run, their workers and their limits. */
    scripts: Omit<ChainDeps, 'variables' | 'logger'>;
    /** What scripts set, kept per place. */
    scriptVariables: ScriptVariables;
    logger: ChainDeps['logger'];
    /** How a `sendRequest` of a script reaches the network. */
    networkFor: NetworkFor;
};

/** What an open resolves with once its scripts let it go: what they set counts. */
export type ConnectionGuard = {
    /** The disk as the scripts saw it, read once for scripts, variables and auth. */
    scope: EnvironmentScope;
    /** What scripts set in the place of the connection: the level above every other. */
    script: Readonly<Record<string, string>>;
    /** The handshake as the window sent it, before any script. */
    base: ConnectionTemplate;
    applied: AppliedTemplate;
};

/** The guard the open goes out with, or why it does not; and what the scripts said either way. */
export type BeforeConnect = {
    output: ChainResult | undefined;
    /** A script truly ran: a retry of the socket would reuse what it fetched once. */
    ran: boolean;
    result: Result<ConnectionGuard>;
};

type ScriptEffect = ChainResult['effects'][number];

/** A cancel is the person's: they closed the connection or opened it again. */
const CODE_OF_END: Partial<Record<string, ErrorCode>> = { Cancelled: 'ws-open-cancelled' };

function isVar(effect: ScriptEffect): effect is Extract<ScriptEffect, { kind: 'var' }> {
    return effect.kind === 'var';
}

/** The values the effects of a script set; the last one of a name wins. */
function varsOf(effects: readonly ScriptEffect[]): Record<string, string> {
    return Object.fromEntries(effects.filter(isVar).map(({ name, value }) => [name, value]));
}

/** The script of `onBeforeConnect`, unless the open skips its scripts. */
export function beforeConnectEntries(input: WsOpenRequest): ChainEntry[] {
    const entry = input.scripts?.onBeforeConnect;

    if (entry === undefined || input.skipScripts === true) {
        return [];
    }

    return [
        {
            level: 'connection',
            name: input.connectionId,
            event: 'onBeforeConnect',
            source: entry.source,
            enabled: entry.enabled,
        },
    ];
}

/** Whether some script of the chain ran: not switched off, not skipped, not off by itself. */
function ranAny(entries: readonly ChainEntry[], output: ChainResult): boolean {
    const enabled = entries.filter((entry) => entry.enabled !== false).length;

    return enabled > output.skipped.length + output.switchedOff;
}

type BeforeRun = {
    scope: EnvironmentScope;
    at: ScriptVariablesPlace;
    input: WsOpenRequest;
    entries: ChainEntry[];
    signal: AbortSignal;
    /** Where the work is, for a script that checks a schema against a model. */
    root: string;
};

function runBefore(deps: ConnectionScriptDeps, run: BeforeRun): Promise<ChainResult> {
    const { scope, at, input, entries, signal, root } = run;
    const script = deps.scriptVariables.values(at);
    const done: ScriptEffect[] = [];

    function photo(): ChainSnapshot {
        return {
            variables: variableSnapshot(scope, { ...script, ...varsOf(done) }),
            request: handshakePhoto(applyConnectionEffects(input.template, done).template),
        };
    }

    return runChain(
        {
            entries,
            snapshot: photo(),
            advance: (_snapshot, effects) => {
                done.push(...effects);

                return photo();
            },
            signal,
            place: at,
            models: () => readModelSchemas(root, input.workspaceId),
            secretNames: scope.secretNames,
            signing: (set) => signingScopeOf(scope, set),
            send: chainSenderOf(deps),
        },
        { ...deps.scripts, variables: deps.scriptVariables, logger: deps.logger },
    );
}

/** The line a socket whose script ran leaves: it stops retrying on its own. */
const NO_RECONNECT_NOTE = scriptNotice('no-reconnect');

/**
 * The script of `onBeforeConnect`, then the guard the open resolves with. The disk is read once
 * here for the scripts, the variables and the auth. An open that skips its scripts still resolves
 * with what scripts set before, and with the rule of destination. A script that fails, or a chain
 * that runs out of time, keeps the socket from opening. A socket whose script ran does not
 * reconnect on its own, and the console says so.
 */
export async function scriptsBeforeConnect(
    deps: ConnectionScriptDeps,
    place: EnvironmentPlace,
    input: WsOpenRequest,
    signal: AbortSignal,
): Promise<BeforeConnect> {
    const at = await scriptPlaceOf(place, input);
    // A connection is not in the collection: no folder of the tree resolves its url or headers.
    const scope = await environmentScope(place, input.workspaceId, input.environmentId, null);
    const entries = beforeConnectEntries(input);
    const output =
        entries.length === 0
            ? undefined
            : await runBefore(deps, { scope, at, input, entries, signal, root: place.root });
    const ran = output !== undefined && ranAny(entries, output);

    if (output?.error !== undefined) {
        return { output, ran, result: chainFailure(output.error, CODE_OF_END) };
    }

    const applied =
        output === undefined
            ? untouched(input.template)
            : applyConnectionEffects(input.template, output.effects);
    const script = deps.scriptVariables.values(at);
    const said =
        output !== undefined && ran
            ? { ...output, logs: [...output.logs, NO_RECONNECT_NOTE] }
            : output;

    return { output: said, ran, result: success({ scope, script, base: input.template, applied }) };
}
