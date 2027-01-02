import { type RequestSendRequest, type Result, type SendResult, success } from '@mandor/ipc';
import {
    declaredTypeOf,
    type FolderChainLevel,
    httpSendOf,
    type HttpResponse,
} from '@mandor/schema';

import type { OAuthAccess } from '../auth/oauth/token-for.js';
import type { CookieJars } from '../cookies/cookie-jars.js';
import type { EnvironmentPlace } from '../environment/environment-scope.js';
import { modelsReadOnce } from '../named-model/run-models.js';
import { bodyHold, type BodyHold } from './body-holds.js';
import { dispatchItem } from './dispatch-item.js';
import { cutAnswerOf, failureOfSend, withCutResponse } from './failure-of-send.js';
import { graphqlVerdictOf } from './graphql-verdict.js';
import type { HttpSendRequest } from './http-send.js';
import type { LiveAnswer } from './live-answer.js';
import type { SendGuard } from './guarded-resolution.js';
import { scriptsBeforeSend, type SendScripts } from './request-scripts.js';
import { namedSecretsOf, type NamedSecret } from './named-secrets.js';
import { typedResponseOf } from './response-of.js';
import { responseBody, scriptsOnResponse } from './response-scripts.js';
import { tellScriptOutput, type SendMarks } from './script-output-push.js';
import type { SendRun } from './send-chain.js';
import { limitsOf } from '../script/run-chain.js';
import { scriptPlaceOf } from '../script/script-place.js';
import type { SendObserver, SentRequest } from './send-event.js';
import type { SyncTransport } from './sync-transport.js';
import type { Unfilled } from './unfilled-names.js';
import { writesOf } from './writes-of.js';

/**
 * What a send asks of whoever sends: the scripts, the transport of Request, where tokens are kept,
 * the jars and who is told. The app hands its own; the CLI, those of one run.
 */
export type SendItemDeps = SendScripts & {
    transport: SyncTransport;
    oauth: OAuthAccess;
    /** The jars of the environments. Absent, no send carries or keeps a cookie. */
    cookieJars?: CookieJars | undefined;
    /** Told how every send ended, once. Absent, nobody is told: a send needs no watcher. */
    afterSend?: SendObserver | undefined;
    /** Where a failure that must not cost the send its answer is written down: the log. */
    warn?: ((message: string) => void) | undefined;
    /**
     * The root whose store keeps the bodies a send spills; that of the origin when absent, where
     * its history names them. A run that keeps no history hands its own, and drops it at the end.
     */
    bodiesRoot?: string | undefined;
    /** What the models its scripts call are read once for: a run; absent, this one send. */
    modelsOwner?: object | undefined;
    /** Hears an answer of events while it arrives: of this one send. Absent, nobody watches. */
    live?: LiveAnswer | undefined;
};

/**
 * The send as it goes: its signal, what left and the marks of its guard, filled so a watcher and
 * the window see them even if it fails.
 */
type Trace = {
    signal: AbortSignal;
    sent: SentRequest | undefined;
    unfilled?: Unfilled;
    chain?: FolderChainLevel[];
    secrets?: NamedSecret[];
    /** The root whose store the bodies of the send go to, and are read from. */
    bodies: string;
    hold: BodyHold;
    /**
     * Whether the request that leaves may change what the server keeps, known once the scripts ran.
     * Until then it is told as if it did: a refusal before it left never reads it.
     */
    writes: boolean;
} & SendMarks;

/** A send once its scripts ran: what the window asked, and the guard it resolves with. */
type Guarded = { input: HttpSendRequest; guard: SendGuard };

async function dispatch(
    deps: SendItemDeps,
    place: EnvironmentPlace,
    { input, guard }: Guarded,
    // The trace itself, never a copy: what left is written on it for the watcher.
    trace: Trace,
): Promise<Result<HttpResponse>> {
    const session = await deps.cookieJars?.session({
        root: place.root,
        workspaceId: input.workspaceId,
        environmentId: input.environmentId,
    });
    const context = {
        place,
        networkFor: deps.networkFor,
        transport: deps.transport,
        oauth: deps.oauth,
        cookies: session?.port,
        hold: trace.hold,
        bodiesRoot: trace.bodies,
        live: deps.live,
        guard,
        onSent: (sent: SentRequest) => {
            trace.sent = sent;
        },
        onGuarded: (guarded: SendMarks['guarded']) => {
            trace.guarded = guarded;
        },
        onUnfilled: (unfilled: Unfilled) => {
            trace.unfilled = unfilled;
        },
    };

    try {
        const { request } = guard.applied;

        trace.writes = writesOf(request);

        const dispatched = await dispatchItem(context, { ...input, request }, {}, trace.signal);

        if (!dispatched.ok) {
            return dispatched;
        }

        trace.heldAt = dispatched.value.response.heldAt;
        trace.redirectNotFollowed = dispatched.value.response.redirectNotFollowed;

        const { bodyType, response, url, answerType } = dispatched.value;
        const answer = typedResponseOf(response, url, answerType);

        // Read here, while the send still holds the file of a body it spilled.
        return success({
            ...answer,
            ...(await graphqlVerdictOf(trace.bodies, answer, bodyType)),
        });
    } finally {
        // What a 3xx or a failed send set before it died is the jar's all the same. A jar that
        // cannot be kept costs the next send its cookies, never this one the answer that came.
        await session?.finish().catch((error: unknown) => {
            deps.warn?.(`cookies: ${error instanceof Error ? error.message : 'not kept'}`);
        });
    }
}

/**
 * Launches the scripts of `onResponse` and lets the answer go without them. The body they read
 * is taken now, while the send holds it. The chain is counted in flight until it ends, so the next
 * send of the same place waits for what it sets.
 */
async function launchOnResponse(
    deps: SendScripts,
    { input, guard }: Guarded,
    run: SendRun,
    trace: Trace & { response: HttpResponse },
): Promise<void> {
    const { payloadBytes } = limitsOf(deps.scripts);
    const answered = {
        guard,
        sent: trace.sent,
        response: trace.response,
        body: await responseBody(
            trace.bodies,
            trace.response.body,
            payloadBytes,
            declaredTypeOf(trace.response),
        ),
    };
    const running = scriptsOnResponse(deps, run, answered).then(
        (output) => {
            tellScriptOutput(deps, { sendId: input.sendId, phase: 'response' }, output, trace);
        },
        (error: unknown) => {
            deps.logger.log('error', `the scripts of an answer ended: ${String(error)}`);
        },
    );

    deps.inFlight.track(run.place, running);
}

/**
 * The scripts of `onBeforeRequest`, then the send, unless a script kept it from leaving; then
 * those of `onResponse`, once there is an answer. The window hears what each phase said.
 */
async function sendWithScripts(
    deps: SendItemDeps,
    place: EnvironmentPlace,
    input: HttpSendRequest,
    trace: Trace,
): Promise<Result<HttpResponse>> {
    const at = await scriptPlaceOf(place, input);
    const run = {
        place: at,
        generation: deps.scriptVariables.generation(at),
        signal: trace.signal,
        models: () => modelsReadOnce(deps.modelsOwner ?? trace, place.root, input.workspaceId),
    };
    const before = await scriptsBeforeSend(deps, place, input, run);
    const phase = { sendId: input.sendId, phase: 'before' } as const;

    if (!before.result.ok) {
        tellScriptOutput(deps, phase, before.output, trace);

        return before.result;
    }

    const guarded = { input, guard: before.result.value };

    trace.chain = guarded.guard.scope.chain;
    trace.secrets = namedSecretsOf(guarded.guard);

    let answer: Result<HttpResponse>;

    try {
        answer = await dispatch(deps, place, guarded, trace);
    } finally {
        tellScriptOutput(deps, phase, before.output, trace);
    }

    if (answer.ok && input.skipScripts !== true) {
        await launchOnResponse(deps, guarded, run, { ...trace, response: answer.value });
    }

    return answer;
}

/**
 * Sends one request of the work, as written, against its environment: the scripts before it, the
 * send, then those of its answer. The item becomes the HTTP request it leaves as here, once;
 * whoever watches is told of the item as the window sent it. Whatever goes wrong comes back as a refusal with a code of its
 * own; whoever watches sends is told how it ended before the bodies it spilled are let go.
 */
export async function sendItem(
    deps: SendItemDeps,
    place: EnvironmentPlace,
    input: RequestSendRequest,
    signal: AbortSignal,
): Promise<SendResult> {
    const startedAt = new Date();
    const bodies = deps.bodiesRoot ?? place.root;
    const trace: Trace = { signal, sent: undefined, bodies, hold: bodyHold(bodies), writes: true };
    let outcome: SendResult;

    try {
        const http = { ...input, request: httpSendOf(input.request) };

        outcome = await sendWithScripts(deps, place, http, trace);
    } catch (error) {
        const { sendReasonOf, cutResponseOf } = deps.transport;
        const refused = failureOfSend(error, sendReasonOf, { writes: trace.writes });

        outcome = withCutResponse(refused, cutAnswerOf(error, cutResponseOf), trace.sent?.url);
    }

    try {
        await deps.afterSend?.({
            root: place.root,
            input,
            startedAt,
            sent: trace.sent,
            unfilled: trace.unfilled,
            withheldCauses: trace.guarded?.withheldCauses,
            chain: trace.chain,
            secrets: trace.secrets,
            outcome,
            hold: trace.hold,
        });
    } finally {
        trace.hold.release();
    }

    return outcome;
}
