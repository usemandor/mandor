import { type Err, failure, type RequestScriptOutput, type Result, success } from '@mandor/ipc';
import { readCollectionTree } from '@mandor/store-fs';

import { memoryCookieJars } from '../cookies/memory-cookie-jars.js';
import type { NetworkFor } from '../network/network-for.js';
import type { EnvironmentPlace } from '../environment/environment-scope.js';
import { responsesInFlight } from '../request/responses-in-flight.js';
import { scriptPlaceOf } from '../script/script-place.js';
import type { ScriptVariablesPlace } from '../script/script-place-key.js';
import type { SendItemDeps } from '../request/send-item.js';
import { createScriptVariables, type ScriptVariables } from '../script/script-variables.js';
import { redactMessage } from '../secret/redact-message.js';
import {
    type CollectionRun,
    type CollectionRunEvent,
    collectionRunSchema,
    type CollectionRunStep,
} from './collection-run.js';
import { type RequestRun, runRequest } from './run-request.js';
import { openRunScratch, type RunScratch } from './run-scratch.js';
import { type RunTarget, runTargets, type TagFilter } from './run-targets.js';
import { unreadableAbove } from './unreadable-chain.js';
import { unreadableUnder } from './unreadable-under.js';

/** What a run asks of whoever runs it: the scripts, the network, the transport and the log. */
export type CollectionRunDeps = Pick<
    SendItemDeps,
    'scripts' | 'logger' | 'networkFor' | 'transport' | 'oauth' | 'warn'
> & {
    /** Told as each request starts and as it ends, so a terminal can draw the run live. */
    onEvent: (event: CollectionRunEvent) => void;
};

/** What a run is pointed at, and how it goes. */
export type CollectionRunInput = {
    workspaceId: string;
    /** The collection, folder or request to run, by its place in the collections. */
    path: string;
    environmentId: string | null;
    /** Sends without running any script; the values the run is handed still resolve. */
    skipScripts?: boolean | undefined;
    /** Stops at the first request that does not pass. */
    bail?: boolean | undefined;
    /**
     * A request no test checked fails on its status, 400 and up, and on the errors of GraphQL in
     * its answer. Wired by `apps/cli/src/run/run-command.ts` and `apps/cli/src/mcp/agent-run.ts`.
     */
    strict?: boolean | undefined;
    /**
     * Each answer is checked against what its request documents for that status. Each step tells
     * it, the totals count the ones that differ and `strict` fails them.
     */
    contract?: boolean | undefined;
    /**
     * Values an agent hands the run: they resolve as if a script had set them, so a destination
     * they move takes no secret and asks no token. The person's go in the place, as `handed`.
     */
    variables?: Readonly<Record<string, string>> | undefined;
    /** Keeps only the requests these tags keep: none left is a refusal, not a run of nothing. */
    tags?: TagFilter | undefined;
    /** Sends every request without checking the certificate of its server. */
    insecure?: boolean | undefined;
};

type Stopped = CollectionRun['stopped'];

type Steps = { steps: CollectionRunStep[]; stopped: Stopped };

/** The values of one run, starting with those it is handed; none when they are more than it holds. */
function runVariables(
    at: ScriptVariablesPlace,
    values: Readonly<Record<string, string>>,
): ScriptVariables | null {
    const variables = createScriptVariables();
    const sets = Object.entries(values).map(([name, value]) => ({ name, value }));
    const verdict = variables.apply(at, variables.generation(at), sets);

    if (verdict === 'full') {
        return null;
    }

    return variables;
}

/** Why a run goes no further after `last`: a cut, or a failure it was told to bail on. */
function stopOf(signal: AbortSignal, bail: boolean, last: CollectionRunStep | undefined): Stopped {
    if (signal.aborted) {
        return 'cancelled';
    }

    if (bail && last?.passed === false) {
        return 'bail';
    }

    return null;
}

/** How the steps of a run go: whether to stop at a failure, who is told, where the bodies are. */
type StepsOptions = { bail: boolean; onEvent: CollectionRunDeps['onEvent']; scratch: RunScratch };

/**
 * The requests of the target one after the other, each told as it starts and as it ends. Once a
 * request is told, nothing reads its big body any more: it goes, and a run holds one at a time.
 */
async function runSteps(
    run: RequestRun,
    targets: readonly RunTarget[],
    { bail, onEvent, scratch }: StepsOptions,
): Promise<Steps> {
    const steps: CollectionRunStep[] = [];

    for (const [index, target] of targets.entries()) {
        const stopped = stopOf(run.signal, bail, steps.at(-1));

        if (stopped !== null) {
            return { steps, stopped };
        }

        onEvent({ kind: 'started', ...target, index, total: targets.length });

        const ran = await runRequest(run, target);

        steps.push(ran.step);
        onEvent({ kind: 'finished', ...ran });
        await scratch.clear();
    }

    return { steps, stopped: run.signal.aborted ? 'cancelled' : null };
}

function differing(steps: readonly CollectionRunStep[]): number {
    return steps.filter((step) => step.contract?.result === 'differs').length;
}

/** What the run comes to: its requests, what it could not read, and the totals of both. */
function runOf(
    { steps, stopped }: Steps,
    unreadable: CollectionRun['unreadable'],
    { started, contract }: { started: number; contract: boolean },
): CollectionRun {
    const tests = steps.flatMap((step) => step.tests);
    const failed = steps.filter((step) => !step.passed).length;

    return {
        steps,
        unreadable,
        totals: {
            requests: steps.length,
            failed,
            tests: tests.length,
            testsFailed: tests.filter((test) => !test.passed).length,
            unverified: steps.filter((step) => !step.verified).length,
            ...(contract ? { differs: differing(steps) } : {}),
        },
        durationMs: Math.round(performance.now() - started),
        stopped,
        passed: failed === 0 && unreadable.length === 0 && stopped === null,
    };
}

/**
 * The network of the machine trusting any certificate: a run told `insecure` dials so whatever it
 * sends, its requests, the tokens they ask for and the sends of its scripts.
 */
function insecureOf(networkFor: NetworkFor): NetworkFor {
    return async (url) => ({ ...(await networkFor(url)), insecure: true });
}

/** The sends of one run: its values, its jars, its scripts in flight and its own store of bodies. */
function requestRun(
    deps: CollectionRunDeps,
    place: EnvironmentPlace,
    input: CollectionRunInput,
    parts: Pick<RequestRun, 'signal' | 'told'> & { variables: ScriptVariables; bodies: string },
): RequestRun {
    const { told, variables, bodies, signal } = parts;

    return {
        deps: {
            ...deps,
            networkFor: input.insecure === true ? insecureOf(deps.networkFor) : deps.networkFor,
            scriptVariables: variables,
            inFlight: responsesInFlight(),
            cookieJars: memoryCookieJars(),
            bodiesRoot: bodies,
            tell: (output) => {
                told.set(output.sendId, [...(told.get(output.sendId) ?? []), output]);
            },
        },
        place,
        workspaceId: input.workspaceId,
        environmentId: input.environmentId,
        skipScripts: input.skipScripts === true,
        strict: input.strict === true,
        contract: input.contract === true,
        told,
        signal,
    };
}

/**
 * Why a run sends nothing at all: the tree does not hold its target, the tags it was handed leave
 * the target no request, or the target holds none. A run of nothing must not pass as green; one
 * whose files did not load runs, and fails for them.
 */
function refusalOf(
    { found, targets }: { found: boolean; targets: readonly RunTarget[] },
    unreadable: CollectionRun['unreadable'],
    input: CollectionRunInput,
): Err | null {
    if (!found) {
        return unreadable.length === 0
            ? failure('not-found', `The collections hold nothing at ${input.path}.`)
            : null;
    }

    if (targets.length > 0 || (unreadable.length > 0 && input.tags === undefined)) {
        return null;
    }

    if (input.tags !== undefined) {
        return failure('not-found', `No request at ${input.path} matches the tags.`);
    }

    return failure('not-found', `${input.path} holds no request to send.`);
}

/**
 * Runs a collection, a folder or one request of a workspace, request after request in the order
 * the tree shows, and answers what each one did. A run is a world of its own: what its scripts set
 * reaches the requests after them and no other run, its cookies live in memory, and the big bodies
 * it spills go to a folder that goes with it. What it tells hides every secret of the session and
 * names no folder of the machine.
 */
export async function runCollection(
    deps: CollectionRunDeps,
    place: EnvironmentPlace,
    input: CollectionRunInput,
    signal: AbortSignal,
): Promise<Result<CollectionRun>> {
    const started = performance.now();
    const { nodes, warnings } = await readCollectionTree(place.root, input.workspaceId);
    const { found, targets } = runTargets(nodes, input.path, input.tags);
    const at = { root: place.root, workspaceId: input.workspaceId };
    const unreadable = [
        ...unreadableUnder(warnings, at, input.path),
        ...(await unreadableAbove(at, targets)),
    ];
    const variables = runVariables(await scriptPlaceOf(place, input), input.variables ?? {});

    const refused = refusalOf({ found, targets }, unreadable, input);

    if (refused !== null) {
        return refused;
    }

    if (variables === null) {
        return failure('bad-request', 'The run was handed more values than a run may hold.');
    }

    const scratch = await openRunScratch(deps.logger);
    const told = new Map<string, RequestScriptOutput[]>();
    const run = requestRun(deps, place, input, { signal, told, variables, bodies: scratch.root });
    const bail = input.bail === true;

    try {
        const steps =
            bail && unreadable.length > 0
                ? { steps: [], stopped: 'bail' as const }
                : await runSteps(run, targets, { bail, onEvent: deps.onEvent, scratch });

        const totalled = runOf(steps, unreadable, { started, contract: run.contract });

        return success(collectionRunSchema.parse(redactMessage(totalled)));
    } finally {
        await scratch.drop();
    }
}
