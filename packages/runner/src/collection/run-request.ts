import { runOperationName } from '@mandor/graphql';
import type { RequestScriptOutput, Result, SendResult } from '@mandor/ipc';
import {
    type FolderChainLevel,
    GRAPHQL_REQUEST_ITEM_KIND,
    GRPC_REQUEST_ITEM_KIND,
    type HttpResponse,
    REQUEST_ITEM_KIND,
    type SendableItem,
    type SendableKind,
    type SendableOf,
} from '@mandor/schema';

import type { EnvironmentPlace } from '../environment/environment-scope.js';
import { modelsOfRun } from '../named-model/run-models.js';
import { SEND_END_CODES } from '../request/request-scripts.js';
import { limitsOf } from '../script/run-chain.js';
import { scriptPlaceOf } from '../script/script-place.js';
import { responseContract, type ResponseContract } from '../request/response-contract.js';
import type { SendObserver, SentRequest } from '../request/send-event.js';
import { toldNames } from '../request/told-names.js';
import type { Unfilled } from '../request/unfilled-names.js';
import type { WithheldCauses } from '../request/withheld-causes.js';
import { sendItem, type SendItemDeps } from '../request/send-item.js';
import { chainFailure } from '../script/chain-failure.js';
import { hiddenBody } from '../secret/hidden-body.js';
import { answerRedactor, redactAnswer, redactMessage } from '../secret/redact-message.js';
import {
    collectionRunStepSchema,
    type CollectionRunStep,
    type RequestAnswer,
    requestAnswerSchema,
} from './collection-run.js';
import { type ContractFailure, contractFailureOf } from './contract-failure.js';
import { exchangeOf } from './exchange-of.js';
import { type RequestSource, storedSource } from './request-source.js';
import type { RunTarget } from './run-targets.js';
import { stepVerdict } from './step-verdict.js';
import { withoutRoot } from './without-root.js';

/** The answer with its body searched for secrets in the text it reads as, whatever its charset. */
function hiddenAsRead(answer: HttpResponse): HttpResponse {
    return { ...answer, ...hiddenBody(answer, answerRedactor()) };
}

/** What every request of one run is sent with, and where what its scripts said is gathered. */
export type RequestRun = {
    /** Every run keeps its bodies in a store of its own. */
    deps: SendItemDeps & { bodiesRoot: string };
    place: EnvironmentPlace;
    workspaceId: string;
    environmentId: string | null;
    skipScripts: boolean;
    /** A request no test checked fails on its status and its GraphQL errors. */
    strict: boolean;
    /** Each answer is checked against what its request documents, and its step tells it. */
    contract: boolean;
    /** What the scripts of each send said, by the id of the send, until its step takes it. */
    told: Map<string, RequestScriptOutput[]>;
    signal: AbortSignal;
};

type StepError = CollectionRunStep['error'];

/** What a send came to: the answer, and the request that was read to send it, when it was read. */
type Sent = {
    answer: SendResult;
    item: SendableItem | null;
    /** What left, when the run checks contracts and something did. */
    request?: SentRequest | undefined;
    /** The names it left written for want of a value. */
    unfilled?: Unfilled | undefined;
    withheldCauses?: WithheldCauses | undefined;
    /** The levels above the request, as the send read them. */
    chain?: readonly FolderChainLevel[] | undefined;
};

/**
 * Sends the request of a target, then waits for the scripts of its answer: the send lets them run
 * on, and what they test belongs to this request, not to the next.
 */
async function sentOf(run: RequestRun, source: RequestSource, sendId: string): Promise<Sent> {
    const read = await source.read();

    if (!read.ok) {
        return { answer: read, item: null };
    }

    const input = {
        sendId,
        workspaceId: run.workspaceId,
        itemPath: source.itemPath,
        environmentId: run.environmentId,
        request: read.value,
        ...(run.skipScripts ? { skipScripts: true } : {}),
    };

    let request: SentRequest | undefined;
    let unfilled: Unfilled | undefined;
    let withheldCauses: WithheldCauses | undefined;
    let chain: readonly FolderChainLevel[] | undefined;
    const afterSend: SendObserver = async (event) => {
        request = event.sent;
        unfilled = event.unfilled;
        withheldCauses = event.withheldCauses;
        chain = event.chain;
        await run.deps.afterSend?.(event);
    };

    const deps = { ...run.deps, afterSend, modelsOwner: run };
    const answer = await sendItem(deps, run.place, input, run.signal);

    await run.deps.inFlight.settled(
        await scriptPlaceOf(run.place, input),
        limitsOf(run.deps.scripts).chainMs,
        run.signal,
    );

    return { answer, item: read.value, request, unfilled, withheldCauses, chain };
}

/** The operation each kind of request runs: GraphQL the one its query names, the rest none. */
const OPERATION_OF_KIND: {
    [K in SendableKind]: (item: SendableOf<K>) => string | undefined;
} = {
    [REQUEST_ITEM_KIND]: () => undefined,
    [GRAPHQL_REQUEST_ITEM_KIND]: ({ graphql }) =>
        runOperationName(graphql.query, graphql.operationName),
    [GRPC_REQUEST_ITEM_KIND]: () => undefined,
};

function operationOfKind<K extends SendableKind>(item: SendableOf<K>): string | undefined {
    return OPERATION_OF_KIND[item.kind](item);
}

/**
 * The operation of a GraphQL request, named the way its history names it, from the query as it
 * was written. A request of HTTP, or one that could not be read, has none: its step has no key.
 */
function operationNameOf(item: SendableItem | null): { operationName?: string } {
    const operationName = item === null ? undefined : operationOfKind(item);

    return operationName === undefined ? {} : { operationName };
}

/** What came back: the answer, or what arrived of one the send failed on. */
function responseIn(answer: SendResult): HttpResponse | undefined {
    return answer.ok ? answer.value : answer.response;
}

/** Why a request did not pass beside its tests: no answer, or a script of its answer that ended. */
function errorOf(answer: Result<HttpResponse>, outputs: readonly RequestScriptOutput[]): StepError {
    if (!answer.ok) {
        return answer.error;
    }

    const ended = outputs.find((output) => output.error !== undefined)?.error;

    if (ended === undefined) {
        return null;
    }

    return chainFailure(ended, SEND_END_CODES).error;
}

/** Where the redirect led that the send did not follow; its step has no key when it had none. */
function notFollowedOf(outputs: readonly RequestScriptOutput[]): { redirectNotFollowed?: string } {
    const to = outputs.find((output) => output.redirectNotFollowed)?.redirectNotFollowed;

    return to === undefined ? {} : { redirectNotFollowed: to };
}

/** What the answer says of the contract of its request, and how it falls short of it. */
type Checked = {
    told: { contract?: ResponseContract };
    failure: ContractFailure | null;
};

/** The answer against what its request documents, when the run checks it and one came. */
async function contractOf(run: RequestRun, sent: Sent): Promise<Checked> {
    const { answer, item, request } = sent;

    if (!run.contract || item === null || !answer.ok) {
        return { told: {}, failure: null };
    }

    const models = await modelsOfRun(run, item);
    const read = { root: run.deps.bodiesRoot, models };
    const contract = await responseContract(item, answer.value, request, read);
    const failure = contractFailureOf({ item, status: answer.value.status, contract });

    return { told: { contract }, failure };
}

/** One request of a run as it ended: its step, told, and what came back beside it. */
export type RequestRan = { step: CollectionRunStep } & RequestAnswer;

/**
 * One request of a run, sent and told: its status, its tests and why it did not pass. Every
 * secret of the session is hidden in the step and in the answer beside it, however the server
 * wrote it back, and no folder of the machine is named in the step.
 */
export async function runRequest(
    run: RequestRun,
    target: RunTarget,
    source: RequestSource = storedSource(run.place.root, run.workspaceId, target.id),
): Promise<RequestRan> {
    const sendId = crypto.randomUUID();
    const started = performance.now();
    const ran = await sentOf(run, source, sendId);
    const { answer, item } = ran;
    const checked = await contractOf(run, ran);
    const outputs = run.told.get(sendId) ?? [];
    const tests = outputs.flatMap((output) => output.tests);
    const error = errorOf(answer, outputs);
    const place = { root: run.place.root, workspaceId: run.workspaceId };
    const verdict = stepVerdict({
        errored: error !== null,
        tests,
        status: answer.ok ? answer.value.status : null,
        graphqlErrors: answer.ok ? answer.value.graphqlErrors : undefined,
        graphqlUninspected: answer.ok && answer.value.graphqlUninspected === true,
        contract: checked.failure,
        strict: run.strict,
    });

    run.told.delete(sendId);

    const step = {
        ...target,
        ...operationNameOf(item),
        ...toldNames(
            outputs.flatMap((output) => output.withheld),
            ran.unfilled,
            ran.withheldCauses,
        ),
        ...notFollowedOf(outputs),
        status: answer.ok ? answer.value.status : null,
        durationMs: Math.round(performance.now() - started),
        ...exchangeOf(answer),
        tests,
        logs: outputs.flatMap((output) => output.logs),
        error:
            error === null
                ? null
                : { code: error.code, message: withoutRoot(error.message, place) },
        verified: verdict.verified,
        failure: verdict.failure,
        ...checked.told,
        scriptsSkipped: run.skipScripts,
        passed: verdict.failure === null,
    };

    const came = responseIn(answer);
    const answered = {
        response: came === undefined ? null : hiddenAsRead(came),
        skippedScripts: outputs.flatMap((output) => output.skipped),
    };

    return {
        step: collectionRunStepSchema.parse(redactMessage(step)),
        ...requestAnswerSchema.parse(redactAnswer(answered)),
    };
}
