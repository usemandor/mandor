import { systemOAuthAccess, type ToldAt } from '@mandor/host';
import {
    success,
    wsOpenRequestSchema,
    type Empty,
    type Result,
    type WsStatePush,
} from '@mandor/ipc';

import {
    type AssertSocketUrl,
    type BeforeConnect,
    beforeConnectEntries,
    type ChainResult,
    type ConnectionGuard,
    type ConnectionScriptDeps,
    type EventNote,
    type NetworkFor,
    type OpenedSocket,
    type ReadSecretValue,
    scriptsBeforeConnect,
    type SecretsOff,
} from '@mandor/runner';
import { URL_UNREADABLE } from '@mandor/schema';

import { beginOpening, cancelledOpen, endOpening, isLatestOpening } from './opening-slot.js';
import { portSocket } from './port-socket.js';
import { renewSocket } from './renew-socket.js';
import { beforeConnectNote, resolveSocket, type SocketInput } from './resolve-socket.js';
import { socketAttempt } from './socket-attempt.js';
import { socketRequestOf } from './socket-request.js';
import { sockJsRefusal } from './sockjs-refusal.js';
import type { SocketManager } from './socket-manager.js';
import type { SubscriptionNames } from './subscription-names.js';

/** What one open needs: the port that carries it and the answers main alone knows. */
type OpenDeps = {
    manager: SocketManager;
    opened: Map<string, OpenedSocket>;
    names: SubscriptionNames;
    /** The `onBeforeConnect` running per connection, so a close or another open can stop it. */
    opening: Map<string, AbortController>;
    assertUrl: AssertSocketUrl;
    readSecret: ReadSecretValue;
    networkFor: NetworkFor;
    /** Absent where no script runs: the open is the one of before scripts existed. */
    scripts?: ConnectionScriptDeps | undefined;
    /** How the state of a socket that is not in the port yet reaches the window. */
    pushState?: ((push: WsStatePush) => void) | undefined;
    /** How what `onBeforeConnect` said reaches the window. */
    onScriptNote?: ((note: EventNote) => void) | undefined;
};

/**
 * The address of an open the contract refuses: one that does not read as a url is told to be
 * fixed, and any other is one the connection type does not take, told with the addresses that
 * fit. The same words tell a url a variable carried at the dial.
 */
const ADDRESS_REFUSED: readonly ToldAt[] = [
    { path: ['template', 'url'], message: URL_UNREADABLE, code: 'ws-url-invalid' },
    { path: ['template', 'url'], code: 'ws-url-scheme' },
];

/** How one open went, read when it ends: whether the tab was told it connects, and by whom. */
type OpenRun = {
    /**
     * The identity of this open, alive until the port has the socket. A close or a newer open of
     * the connection aborts it wherever the open is waiting, not only while a script runs.
     */
    controller: AbortController;
    /** The tab was told `connecting` before a script: a way out that opens nothing says `closed`. */
    connecting: boolean;
    /**
     * Whether no other open of the connection began since this one did, read when it left the
     * slot: a superseded open never tells the tab a state, whether a close or another open
     * stopped it. Unset while it is still in the slot.
     */
    latest: boolean | undefined;
    /** The port has the socket: from here the port tells every state. */
    ported: boolean;
    /** Why the open stopped before the port, with a code of its own. */
    refusal: Result<Empty> | undefined;
    /** What `onBeforeConnect` said, unless the person stopped it. */
    said: ChainResult | undefined;
    /** How the handshake went out, once it resolved. */
    secretsOff: SecretsOff;
    withheld: string[];
};

function say(deps: OpenDeps, connectionId: string, state: WsStatePush['state']): void {
    deps.pushState?.({ connectionId, state });
}

/** Whether a close or a newer open stopped this one. */
function isCancelled(run: OpenRun): boolean {
    return run.controller.signal.aborted;
}

/** Lets this open go from the slot, noting first whether it was still the latest of the connection. */
function leaveOpening(deps: OpenDeps, run: OpenRun, connectionId: string): void {
    run.latest ??= isLatestOpening(deps.opening, connectionId, run.controller);

    endOpening(deps.opening, connectionId, run.controller);
}

/** Ends the open with its refusal when it was cancelled; the port has seen nothing of it. */
function stopped(run: OpenRun): boolean {
    if (!isCancelled(run)) {
        return false;
    }

    run.refusal = cancelledOpen();

    return true;
}

/**
 * Runs `onBeforeConnect` while the tab says it is connecting. A close, another open of the same
 * connection, or letting the handlers go aborts it; an aborted one opens nothing and paints no
 * failure.
 */
async function runBeforeConnect(
    deps: OpenDeps,
    scripts: ConnectionScriptDeps,
    run: OpenRun,
    input: SocketInput,
): Promise<BeforeConnect> {
    run.connecting = true;
    say(deps, input.connectionId, 'connecting');

    const before = await scriptsBeforeConnect(scripts, input.place, input, run.controller.signal);

    if (isCancelled(run)) {
        return { ...before, result: cancelledOpen() };
    }

    run.said = before.output;

    return before;
}

type Guarded = { guard: ConnectionGuard | undefined };

/** The guard of the open, once its scripts let it go; nothing when no script machinery exists. */
async function guardOf(deps: OpenDeps, run: OpenRun, input: SocketInput): Promise<Result<Guarded>> {
    const scripts = deps.scripts;

    if (scripts === undefined) {
        return success({ guard: undefined });
    }

    // Nothing to run: the guard of what scripts set before, with no state of its own.
    const before =
        beforeConnectEntries(input).length === 0
            ? await scriptsBeforeConnect(scripts, input.place, input, run.controller.signal)
            : await runBeforeConnect(deps, scripts, run, input);

    return before.result.ok ? success({ guard: before.result.value }) : before.result;
}

/**
 * Opens the socket a renderer asked for, through the network the settings name for its url. The
 * `onBeforeConnect` of the connection runs first; a script that fails, runs out of time or is
 * cancelled opens nothing.
 */
export async function openSocket(deps: OpenDeps, raw: unknown): Promise<Result<Empty>> {
    const request = socketRequestOf(wsOpenRequestSchema, raw, deps.readSecret, ADDRESS_REFUSED);

    if (!request.ok) {
        return request;
    }

    const input = { ...request.value.data, place: request.value.place };
    const run: OpenRun = {
        controller: beginOpening(deps.opening, input.connectionId),
        connecting: false,
        latest: undefined,
        ported: false,
        refusal: undefined,
        said: undefined,
        secretsOff: null,
        withheld: [],
    };

    async function open(): Promise<void> {
        try {
            const guarded = await guardOf(deps, run, input);

            if (!guarded.ok) {
                run.refusal = guarded;

                return;
            }

            await dial(deps, run, input, guarded.value);
        } finally {
            // An open that failed before the port had the socket is still the connection's
            // opening until here: a way out that skips `dial` would leave a controller nobody ends.
            leaveOpening(deps, run, input.connectionId);
        }
    }

    const attempt = await socketAttempt('ws-open-failed', open, input.transport);
    const result = sockJsRefusal(input, run.refusal ?? attempt);

    if (run.said !== undefined) {
        deps.onScriptNote?.(beforeConnectNote(input.connectionId, run.said, run));
    }

    if (!result.ok && run.connecting && run.latest === true && !run.ported) {
        say(deps, input.connectionId, 'closed');
    }

    return result;
}

/** Resolves the handshake with the guard and hands it to the port; the slot is this open's. */
async function dial(
    deps: OpenDeps,
    run: OpenRun,
    input: SocketInput,
    { guard }: Guarded,
): Promise<void> {
    // A close that came while the scripts ran, or the guard was read, stops the open here.
    if (stopped(run)) {
        return;
    }

    const { entry, request, network, withheld } = await resolveSocket(deps, input, {
        guard,
        oauth: systemOAuthAccess,
    });

    // The last wait: after it nothing awaits before the port has the socket, so a close or a
    // newer open that came during any wait above is seen here and nowhere later.
    if (stopped(run)) {
        return;
    }

    leaveOpening(deps, run, input.connectionId);
    run.secretsOff = entry.secretsOff;
    run.withheld = withheld;

    const renew = renewSocket(deps, input, entry);

    await portSocket(
        deps,
        { entry, request: { ...request, renew }, network, written: input.subscriptions },
        run,
    );
}
