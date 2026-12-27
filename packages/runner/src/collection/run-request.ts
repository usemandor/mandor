import { runOperationName } from '@mandor/graphql';
import { type RequestScriptOutput, type Result, success } from '@mandor/ipc';
import {
    GRAPHQL_REQUEST_ITEM_KIND,
    type HttpResponse,
    parseSendableItem,
    REQUEST_ITEM_KIND,
    type SendableItem,
    type SendableKind,
    type SendableOf,
} from '@mandor/schema';
import { readItem } from '@mandor/store-fs';

import type { EnvironmentPlace } from '../environment/environment-scope.js';
import { failureOfRun } from '../failure/failure-of-run.js';
import { SEND_END_CODES } from '../request/request-scripts.js';
import { limitsOf } from '../script/run-chain.js';
import { scriptPlaceOf } from '../script/script-place.js';
import { responseContract, type ResponseContract } from '../request/response-contract.js';
import type { SendObserver, SentRequest } from '../request/send-event.js';
import { sendItem, type SendItemDeps } from '../request/send-item.js';
import { chainFailure } from '../script/chain-failure.js';
import { redactAnswer, redactMessage } from '../secret/redact-message.js';
import {
    collectionRunStepSchema,
    type CollectionRunStep,
    type RequestAnswer,
    requestAnswerSchema,
} from './collection-run.js';
import type { RunTarget } from './run-targets.js';
import { stepVerdict } from './step-verdict.js';
import { withoutRoot } from './without-root.js';

/** What every request of one run is sent with, and where what its scripts said is gathered. */
export type RequestRun = {
    deps: SendItemDeps;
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

/**
 * The request a target names, read from its file with its kind: one that does not hold a request
 * sent over HTTP is a refusal.
 */
async function requestOf(run: RequestRun, id: string): Promise<Result<SendableItem>> {
    try {
        return success(parseSendableItem(await readItem(run.place.root, run.workspaceId, id)));
    } catch (error) {
        return failureOfRun(error);
    }
}

/** What a send came to: the answer, and the request that was read to send it, when it was read. */
type Sent = {
    answer: Result<HttpResponse>;
    item: SendableItem | null;
    /** What left, when the run checks contracts and something did. */
    request?: SentRequest | undefined;
};

/**
 * Sends the request of a target, then waits for the scripts of its answer: the send lets them run
 * on, and what they test belongs to this request, not to the next.
 */
async function sentOf(run: RequestRun, target: RunTarget, sendId: string): Promise<Sent> {
    const read = await requestOf(run, target.id);

    if (!read.ok) {
        return { answer: read, item: null };
    }

    const input = {
        sendId,
        workspaceId: run.workspaceId,
        itemPath: target.id,
        environmentId: run.environmentId,
        request: read.value,
        ...(run.skipScripts ? { skipScripts: true } : {}),
    };

    let request: SentRequest | undefined;
    const afterSend: SendObserver = async (event) => {
        request = event.sent;
        await run.deps.afterSend?.(event);
    };

    const answer = await sendItem({ ...run.deps, afterSend }, run.place, input, run.signal);

    await run.deps.inFlight.settled(
        await scriptPlaceOf(run.place, input),
        limitsOf(run.deps.scripts).chainMs,
        run.signal,
    );

    return { answer, item: read.value, request };
}

/** The operation each kind of request runs: a request of HTTP none, GraphQL the one its query names. */
const OPERATION_OF_KIND: {
    [K in SendableKind]: (item: SendableOf<K>) => string | undefined;
} = {
    [REQUEST_ITEM_KIND]: () => undefined,
    [GRAPHQL_REQUEST_ITEM_KIND]: ({ graphql }) =>
        runOperationName(graphql.query, graphql.operationName),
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

/** The secrets the send left as `{{name}}`, once each: its step has no key when it left none. */
function withheldOf(outputs: readonly RequestScriptOutput[]): { secretsWithheld?: string[] } {
    const names = [...new Set(outputs.flatMap((output) => output.withheld))];

    return names.length === 0 ? {} : { secretsWithheld: names };
}

/** The answer against what its request documents, when the run checks it and one came. */
async function contractOf(
    run: RequestRun,
    { answer, item, request }: Sent,
): Promise<{ contract?: ResponseContract }> {
    if (!run.contract || item === null || !answer.ok) {
        return {};
    }

    return { contract: await responseContract(item, answer.value, request) };
}

/** One request of a run as it ended: its step, told, and what came back beside it. */
export type RequestRan = { step: CollectionRunStep } & RequestAnswer;

/**
 * One request of a run, sent and told: its status, its tests and why it did not pass. Every
 * secret of the session is hidden in the step and in the answer beside it, however the server
 * wrote it back, and no folder of the machine is named in the step.
 */
export async function runRequest(run: RequestRun, target: RunTarget): Promise<RequestRan> {
    const sendId = crypto.randomUUID();
    const started = performance.now();
    const ran = await sentOf(run, target, sendId);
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
        differs: checked.contract?.result === 'differs',
        strict: run.strict,
    });

    run.told.delete(sendId);

    const step = {
        ...target,
        ...operationNameOf(item),
        ...withheldOf(outputs),
        status: answer.ok ? answer.value.status : null,
        durationMs: Math.round(performance.now() - started),
        tests,
        logs: outputs.flatMap((output) => output.logs),
        error:
            error === null
                ? null
                : { code: error.code, message: withoutRoot(error.message, place) },
        verified: verdict.verified,
        failure: verdict.failure,
        ...checked,
        scriptsSkipped: run.skipScripts,
        passed: verdict.failure === null,
    };

    const answered = {
        response: answer.ok ? answer.value : null,
        skippedScripts: outputs.flatMap((output) => output.skipped),
    };

    return {
        step: collectionRunStepSchema.parse(redactMessage(step)),
        ...requestAnswerSchema.parse(redactAnswer(answered)),
    };
}
