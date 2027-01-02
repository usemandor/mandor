import { performance } from 'node:perf_hooks';
import type { Dispatcher } from 'undici';

import { heldSpill } from '../body/held-spill.js';
import { BodyReader } from '../body/read-body.js';
import { bodyWatchOf } from '../live/body-watch.js';
import { dispatcherOf } from '../proxy/dispatcher-of.js';
import { followRedirects } from '../redirect/follow-redirects.js';
import type { ConnectionPhases } from '../timing/connection-phases.js';
import type { SyncRequest } from '../request/sync-request.js';
import type { SyncResponse } from '../response/sync-response.js';
import { assertHttpUrl } from '../url/assert-http-url.js';
import { watchAborts } from './abort-watch.js';
import { errorReasonOf } from './error-reason-of.js';
import { dispatchOptionsOf, encodingsOf, headOf } from './hop-response.js';
import { RawResponseHandler } from './response-handler.js';
import { proxyFailureOf } from './proxy-failure-of.js';
import { sendDroppingRefused } from './send-dropping-refused.js';
import { type HopOutcome, settleHop } from './settle-hop.js';
import { SyncSendError } from './sync-send-error.js';
import { waitForSpill } from './wait-for-spill.js';
import { watchedBody } from './watched-body.js';
import { sendFailure, type Wire } from './send-failure.js';

/**
 * One dispatch: one dispatcher, one timed connector, one hop of the chain. Undici's `dispatch`
 * does not watch the signal on its own: the transport listens to the combined signal and calls
 * `controller.abort` with the named error, so the request dies with `aborted` or
 * `timeout-total`, not with a bare error. The body flows straight into the reader — decoded,
 * hashed, spilled when it crosses the threshold — never accumulated whole in memory.
 */
function sendOnce(
    request: SyncRequest,
    url: URL,
    watch: ReturnType<typeof watchAborts>,
    wire: Wire,
): Promise<HopOutcome> {
    wire.started = false;

    return new Promise((resolve, reject) => {
        const phases: ConnectionPhases = {
            dnsMs: 0,
            connectMs: 0,
            tlsMs: 0,
            firstByteAt: 0,
            lastPhaseEndAt: 0,
            alpnProtocol: null,
            network: null,
        };
        const agent = dispatcherOf(request, phases);
        const handler = new RawResponseHandler();
        let reader: BodyReader | undefined;
        let active: Dispatcher.DispatchController | undefined;

        const onAbort = (): void => {
            const reason = errorReasonOf(watch.combined.reason, watch.source());
            const error = new SyncSendError(reason, `request did not finish: ${reason}`);

            if (active !== undefined) {
                active.abort(error);

                return;
            }

            // Undici hands out the controller only once the socket is up. While the name
            // resolves, the handshake runs or a proxy sits on the tunnel, nothing else stops
            // the request: the dispatcher is torn down with it, and the request fails at once.
            void agent.destroy(error);
        };

        const settle = (error: Error | undefined): void => {
            watch.combined.removeEventListener('abort', onAbort);
            const named = error && (proxyFailureOf(error, request, wire.started) ?? error);

            settleHop({ agent, reader, handler, phases }, request, named).then(resolve, reject);
        };

        watch.combined.addEventListener('abort', onAbort, { once: true });

        agent.dispatch(dispatchOptionsOf(request, url), {
            onRequestStart: (controller) => {
                active = controller;
                wire.started = true;

                return true;
            },
            onResponseStart: (controller, status, names, statusMessage) => {
                if (phases.firstByteAt === 0) {
                    phases.firstByteAt = performance.now();
                }

                const { receivedHeaders } = phases;
                const answered =
                    receivedHeaders === undefined ? controller : { rawHeaders: receivedHeaders };
                const started = handler.onResponseStart(answered, status, names, statusMessage);

                reader = BodyReader.start(
                    encodingsOf(handler.head.headers),
                    request.spill,
                    request.maxResponseBytes,
                );
                reader.watcher = bodyWatchOf(request.live, () => headOf(handler, phases, request));

                if (reader.watcher !== undefined && request.live?.timed !== true) {
                    watch.unclock();
                }

                return started;
            },
            onResponseData: (controller, chunk) => {
                reader?.onWireChunk(chunk);

                const failure = reader?.failure;

                // A body that can no longer finish is not downloaded to the end: the reader says why.
                if (failure !== undefined) {
                    controller.abort(failure);

                    return true;
                }

                if (reader !== undefined) {
                    waitForSpill(controller, reader);
                }

                return true;
            },
            onResponseEnd: () => {
                handler.onResponseEnd();
                settle(undefined);

                return true;
            },
            onResponseError: (controller, error) => {
                handler.onResponseError(controller, error);
                settle(error);

                return true;
            },
        });

        // A hop dispatched after the abort already fired hears no event: it is torn down here.
        if (watch.combined.aborted) {
            onAbort();
        }
    });
}

/**
 * Waits for `work` while the send lives: a cancel or the total clock ends the wait at once, with
 * the reason of the abort, even when `work` never settles.
 */
function whileSending<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
    if (signal.aborted) {
        return Promise.reject(signal.reason as Error);
    }

    return new Promise<T>((resolve, reject) => {
        function onAbort(): void {
            reject(signal.reason as Error);
        }

        signal.addEventListener('abort', onAbort, { once: true });
        work.then(resolve, reject).finally(() => {
            signal.removeEventListener('abort', onAbort);
        });
    });
}

/**
 * Every hop dials as its own url does, the first one too; without a dialer, as the request says.
 * Finding the network of a url can take as long as the system does — a proxy script that never
 * answers — so it runs inside the send: the cancel and the total clock reach it.
 */
async function dialed(
    first: SyncRequest,
    hop: SyncRequest,
    signal: AbortSignal,
): Promise<SyncRequest> {
    if (first.dial === undefined) {
        return hop;
    }

    const { proxy, tls } = await whileSending(first.dial(hop.url), signal);

    return { ...hop, proxy, tls };
}

/** `totalMs` covers the whole send, every hop of it. */
function timed(response: SyncResponse, startedAt: number): SyncResponse {
    return {
        ...response,
        timings: { ...response.timings, totalMs: performance.now() - startedAt },
    };
}

/**
 * Sends one request and resolves with what the wire produced. Every hop gets its own dispatcher
 * — per-request TLS stays per-request, and the phases the response reports are those of the
 * last hop, the one that produced the body — while `totalMs` covers the whole send. The
 * redirect rules live in `followRedirects`; the errors leave as `SyncSendError` with a reason
 * from the closed list, never as a bare undici or system error. One that happens once the head of
 * the response arrived carries what there is of it in `response`.
 */
export async function sendRequest(
    request: SyncRequest,
    signal: AbortSignal,
): Promise<SyncResponse> {
    assertHttpUrl(request.url);
    const startedAt = performance.now();
    const watch = watchAborts(signal, request.timeouts.totalMs);
    const wire: Wire = { started: false };
    const spill = heldSpill(request.spill);
    const sending = watchedBody(request.body, watch.combined);

    try {
        const first = { ...request, body: sending.body, spill: spill.port };
        const { response, hops, ...stopped } = await followRedirects(first, async (one) => {
            // Another hop goes out: what the one before spilled is no part of the answer.
            await spill.drop();

            const outcome = await sendDroppingRefused(
                await dialed(request, one, watch.combined),
                (hop) => sendOnce(hop, assertHttpUrl(hop.url), watch, wire),
            );

            return outcome.response;
        });

        const filed = await spill.file(response);

        return { ...timed(filed, startedAt), redirects: hops, ...stopped };
    } catch (error) {
        // What the body failed with says more than the error of the socket it cut.
        const held = { source: watch.source, wire, spill, headers: request.headers };
        const failed = sending.failure() ?? (await sendFailure(error, held));

        if (failed instanceof SyncSendError && failed.response !== undefined) {
            failed.response = timed(failed.response, startedAt);
        }

        throw failed;
    } finally {
        watch.stop();
        await sending.close();
        await spill.drop();
    }
}
