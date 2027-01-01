import {
    CHANNELS,
    failure,
    success,
    wsCloseRequestSchema,
    type Empty,
    type Result,
    type WsStatePush,
} from '@mandor/ipc';

import {
    type AppHandlerContext,
    type HandlerIpc,
    type PushTarget,
    pushToWindow,
} from '@mandor/host';
import {
    type AssertSocketUrl,
    type ConnectionScriptDeps,
    type EventNote,
    type NetworkFor,
    newScriptEvents,
    type OpenedSocket,
    type ReadSecretValue,
    type ScriptEvents,
    type ScriptEventsDeps,
} from '@mandor/runner';

import type { ActivityRecorder } from '../record/activity-recorder.js';
import { registerActivityWeight } from './activity-weight.js';
import { openSocket } from './open-socket.js';
import type { OpeningEnd } from './opening-slot.js';
import { retryNowSocket } from './retry-now-socket.js';
import { sendOverSocket } from './send-over-socket.js';
import { socketAttempt } from './socket-attempt.js';
import type { CreateSocketManager, SocketManager } from './socket-manager.js';
import { SubscriptionNames } from './subscription-names.js';
import { windowBatch } from './window-tail.js';
import { registerWsGraphqlHandlers } from './ws-graphql.handlers.js';
import { registerWsSubscriptionHandlers } from './ws-subscription.handlers.js';

export type WsHandlerDeps = {
    window: PushTarget;
    /** Absent in an app whose transport opens no socket. Mandor Request is that app. */
    createManager?: CreateSocketManager | undefined;
    /** Supplied by the async app so the shared host does not choose a transport. */
    assertUrl?: AssertSocketUrl | undefined;
    /** How a value declared secret is read while a connection resolves. */
    readSecret: ReadSecretValue;
    /** The proxy and the certificates of the settings, for the url a socket dials. */
    networkFor: NetworkFor;
    /** Absent where nothing records: the recording writes beside the push it mirrors. */
    recorder?: ActivityRecorder | undefined;
    /** What this machine approved, the switch and the workers. Absent: no script runs. */
    scriptWorker?: AppHandlerContext['scripts'] | undefined;
    /** What scripts set, the same values the window clears. */
    scriptVariables?: AppHandlerContext['scriptVariables'] | undefined;
    logger?: ConnectionScriptDeps['logger'] | undefined;
    /** Where what the scripts of a connection said goes. Absent: nowhere. */
    onScriptNote?: ((note: EventNote) => void) | undefined;
    /** The caps of the scripts that run while a socket lives. Absent: those of `SCRIPT_LIMITS`. */
    scriptLimits?: ScriptEventsDeps['limits'];
    /** Tells when the machine wakes from sleep; returns how to stop hearing it. */
    onResume?: ((listener: () => void) => () => void) | undefined;
};

/** What the state of a socket starts or ends among its scripts. */
const SCRIPTS_ON_STATE: Partial<
    Record<WsStatePush['state'], (events: ScriptEvents, connectionId: string) => void>
> = {
    open: (events, connectionId) => {
        events.connected(connectionId);
    },
    closed: (events, connectionId) => {
        events.ended(connectionId);
    },
    error: (events, connectionId) => {
        events.ended(connectionId);
    },
};

/** The scripts of a connection, when the app brought all they need. */
function scriptsOf(deps: WsHandlerDeps): ConnectionScriptDeps | undefined {
    const { scriptWorker, scriptVariables, logger, networkFor } = deps;

    if (scriptWorker === undefined || scriptVariables === undefined || logger === undefined) {
        return undefined;
    }

    return { scripts: scriptWorker, scriptVariables, logger, networkFor };
}

/**
 * The three channels that reach a socket, and the two that come back. The scheme of the URL
 * is decided here, at the border of main: the renderer already checked it, and the renderer
 * is the part of Mandor a stranger can reach.
 *
 * An app that brings no port registers nothing: a renderer that asks for a channel that was
 * never registered is refused, which is the truth, and a manager invented to fill the hole
 * would be a socket nobody asked for.
 */
export function registerWsHandlers(ipc: HandlerIpc, deps: WsHandlerDeps): () => void {
    const createManager = deps.createManager;
    const assertUrl = deps.assertUrl;

    if (createManager === undefined || assertUrl === undefined) {
        return () => undefined;
    }

    const opened = new Map<string, OpenedSocket>();
    const opening = new Map<string, AbortController>();
    const names = new SubscriptionNames();
    const tell = (note: EventNote) => deps.onScriptNote?.(note);
    const activity = registerActivityWeight(ipc);
    const events = newScriptEvents({
        scripts: scriptsOf(deps),
        opened,
        send: (request) => manager.send(request),
        say: tell,
        limits: deps.scriptLimits,
    });
    const manager = createManager({
        onState: (push) => {
            pushToWindow(deps.window, CHANNELS.wsState, push);
            // onConnect on each open, a reconnect too; the end of the socket ends its onMessage.
            SCRIPTS_ON_STATE[push.state]?.(events, push.connectionId);
        },
        onActivity: (push) => {
            // The recording writes what arrived as it arrived: beside the push, never after it.
            deps.recorder?.write(push);
            pushToWindow(deps.window, CHANNELS.wsActivity, {
                ...push,
                environmentId: opened.get(push.connectionId)?.environmentId ?? null,
                ...windowBatch(push.records, activity.bytes()),
                ...names.statesOf(push.connectionId, push.records),
            });
            // onMessage queues what arrived and never makes the port wait.
            events.arrived(push.connectionId, push.records);
        },
    });

    ipc.handle(CHANNELS.wsOpen, (_event, raw) =>
        openSocket(
            {
                manager,
                opened,
                names,
                opening,
                assertUrl,
                readSecret: deps.readSecret,
                networkFor: deps.networkFor,
                scripts: scriptsOf(deps),
                pushState: (push) => {
                    pushToWindow(deps.window, CHANNELS.wsState, push);
                },
                onScriptNote: tell,
            },
            raw,
        ),
    );
    ipc.handle(CHANNELS.wsSend, (_event, raw) =>
        sendOverSocket(
            {
                manager,
                opened,
                readSecret: deps.readSecret,
                scriptVariables: deps.scriptVariables,
            },
            raw,
        ),
    );
    ipc.handle(CHANNELS.wsClose, (_event, raw) =>
        closeSocket({ manager, opened, opening, events }, raw),
    );
    ipc.handle(CHANNELS.wsRetryNow, (_event, raw) => retryNowSocket(manager, raw));
    // The window asks when the network returns, main when the machine wakes: the same check.
    ipc.handle(CHANNELS.wsCheckLines, () => {
        manager.checkLines();

        return Promise.resolve(success({}));
    });

    const stopHearing = deps.onResume?.(() => {
        manager.checkLines();
    });

    const removeGraphql = registerWsGraphqlHandlers(ipc, {
        manager,
        opened,
        readSecret: deps.readSecret,
        scriptVariables: deps.scriptVariables,
    });

    const removeSubscriptions = registerWsSubscriptionHandlers(ipc, {
        manager,
        opened,
        names,
        readSecret: deps.readSecret,
        scriptVariables: deps.scriptVariables,
    });

    return () => {
        for (const controller of opening.values()) {
            controller.abort('closed' satisfies OpeningEnd);
        }

        opening.clear();
        stopHearing?.();
        events.dispose();
        manager.disposeAll();
        opened.clear();
        ipc.removeHandler(CHANNELS.wsOpen);
        ipc.removeHandler(CHANNELS.wsSend);
        ipc.removeHandler(CHANNELS.wsClose);
        ipc.removeHandler(CHANNELS.wsRetryNow);
        ipc.removeHandler(CHANNELS.wsCheckLines);
        removeGraphql();
        removeSubscriptions();
        names.clear();
        activity.remove();
    };
}

type CloseDeps = {
    manager: SocketManager;
    opened: Map<string, OpenedSocket>;
    opening: Map<string, AbortController>;
    events: ScriptEvents;
};

async function closeSocket(deps: CloseDeps, raw: unknown): Promise<Result<Empty>> {
    const request = wsCloseRequestSchema.safeParse(raw);

    if (!request.success) {
        return failure('bad-request', request.error.message);
    }

    const id = request.data.connectionId;

    // The script still running before the open stops here: the socket it was for never opens. It
    // stays in the slot until it ends itself, so an open that begins meanwhile is the one that
    // replaces it, and the stopped one can tell it is no longer the latest.
    deps.opening.get(id)?.abort('closed' satisfies OpeningEnd);

    deps.events.ended(id);

    const closing = deps.opened.get(id);

    // Closing has no code of its own: the contract names the two failures that can cost the
    // user a message, and a close that refused is not one of them.
    return socketAttempt('unknown', async () => {
        await deps.manager.close(request.data);

        // An open that came while this one closed holds the slot now: only this entry leaves.
        if (deps.opened.get(id) === closing) {
            deps.opened.delete(id);
        }
    });
}
