import { CHANNELS, success } from '@mandor/ipc';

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
    type ScriptEventsDeps,
} from '@mandor/runner';

import type { ActivityRecorder } from '../record/activity-recorder.js';
import { registerActivityWeight } from './activity-weight.js';
import { closeEverySocket, closeSocket } from './close-socket.js';
import { openSocket } from './open-socket.js';
import type { OpeningEnd } from './opening-slot.js';
import { watchPages } from './page-watch.js';
import { retryNowSocket } from './retry-now-socket.js';
import { sendOverSocket } from './send-over-socket.js';
import type { CreateSocketManager } from './socket-manager.js';
import { SubscriptionNames } from './subscription-names.js';
import { windowBatch } from './window-tail.js';
import { registerWsGraphqlHandlers } from './ws-graphql.handlers.js';
import { registerWsGrpcHandlers } from './ws-grpc.handlers.js';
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
    const activity = registerActivityWeight(ipc);
    const events = newScriptEvents({
        scripts: scriptsOf(deps),
        opened,
        send: (request) => manager.send(request),
        say: (note) => deps.onScriptNote?.(note),
        limits: deps.scriptLimits,
    });
    const manager = createManager({
        onState: (push) => {
            pushToWindow(deps.window, CHANNELS.wsState, push);

            // onConnect on each open, a reconnect too. A socket that ends by itself cuts nothing:
            // what it said last still waits for its onMessage.
            if (push.state === 'open') {
                events.connected(push.connectionId);
            }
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

    // What asking anything of an open socket takes, whoever asks.
    const sockets = {
        manager,
        opened,
        opening,
        events,
        readSecret: deps.readSecret,
        scriptVariables: deps.scriptVariables,
    };

    // A page that reloads or dies asks for no close, and the one after it knows of no socket.
    const pages = watchPages(() => {
        closeEverySocket(sockets);
    });

    ipc.handle(CHANNELS.wsOpen, (event, raw) => {
        pages.seen(event);

        return openSocket(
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
                onScriptNote: deps.onScriptNote,
            },
            raw,
        );
    });
    ipc.handle(CHANNELS.wsSend, (_event, raw) => sendOverSocket(sockets, raw));
    ipc.handle(CHANNELS.wsClose, (_event, raw) => closeSocket(sockets, raw));
    ipc.handle(CHANNELS.wsRetryNow, (_event, raw) => retryNowSocket(manager, raw));
    // The window asks when the network returns, main when the machine wakes: the same check.
    ipc.handle(CHANNELS.wsCheckLines, () => {
        manager.checkLines();

        return Promise.resolve(success({}));
    });

    const stopHearing = deps.onResume?.(() => {
        manager.checkLines();
    });

    // What each protocol answers beyond the channels every socket has.
    const removals = [
        registerWsGraphqlHandlers(ipc, sockets),
        registerWsGrpcHandlers(ipc, sockets),
        registerWsSubscriptionHandlers(ipc, { ...sockets, names }),
    ];

    return () => {
        for (const controller of opening.values()) {
            controller.abort('closed' satisfies OpeningEnd);
        }

        opening.clear();
        stopHearing?.();
        pages.stop();
        events.dispose();
        manager.disposeAll();
        opened.clear();
        ipc.removeHandler(CHANNELS.wsOpen);
        ipc.removeHandler(CHANNELS.wsSend);
        ipc.removeHandler(CHANNELS.wsClose);
        ipc.removeHandler(CHANNELS.wsRetryNow);
        ipc.removeHandler(CHANNELS.wsCheckLines);
        removals.forEach((remove) => {
            remove();
        });
        names.clear();
        activity.remove();
    };
}
