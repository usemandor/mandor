import {
    type EventNote,
    networkFieldsOf,
    noteOfChain,
    type OpenedSocket,
    resolveWsOpen,
    scriptsBeforeConnect,
    type SecretsOff,
    type WithheldCauses,
} from '@mandor/runner';
import { assertSocketUrl, NO_RETRIES, SocketOpenError } from '@mandor/transport-async';

import { assertResolvedHost } from '../../run/unresolved-host.js';
import type { Target } from './connection-target.js';
import { unlessAborted } from './unless-aborted.js';
import type { Closure, WatchedSocket } from './watched-socket.js';

/** Why the whole test stops before it was done. */
export type Cut = 'timeout' | 'cancelled';

type OpenFailure = { reason: string; message: string; closure?: Closure | undefined };

/** What came of opening: where it dialed and, once open, what every send of it reads. */
export type Opening = {
    url?: string;
    secretsOff?: SecretsOff;
    withheld?: string[];
    withheldCauses?: WithheldCauses | undefined;
    entry?: OpenedSocket;
    /** How many topic filters a broker was asked for on opening. */
    asked?: number;
    error?: OpenFailure;
};

export type OpeningRun = {
    target: Target;
    socket: WatchedSocket;
    say: (note: EventNote) => void;
    signal: AbortSignal;
};

const CUT_MESSAGES: Record<Cut, string> = {
    timeout: 'The connection did not open within "timeoutMs".',
    cancelled: 'The test was cancelled before the connection opened.',
};

/** The script before the connection said no, or broke: nothing is dialed. */
class ScriptRefusal extends Error {}

/** Why the open did not happen, in the words of whoever refused it. */
function failureOf(error: unknown, signal: AbortSignal): OpenFailure {
    if (signal.aborted) {
        const reason = signal.reason as Cut;

        return { reason, message: CUT_MESSAGES[reason] };
    }

    if (error instanceof ScriptRefusal) {
        return { reason: 'script', message: error.message };
    }

    if (error instanceof SocketOpenError) {
        const message = error.answer ?? error.message;

        return { reason: error.reason, message, closure: error.closure };
    }

    return { reason: 'invalid', message: error instanceof Error ? error.message : String(error) };
}

/** The script before the connection; what it lets through, or why it keeps the socket shut. */
async function guardOf({ target, say, signal }: OpeningRun) {
    const { scripts, place, open } = target;
    const before = await scriptsBeforeConnect(scripts, place, open, signal);

    if (before.output !== undefined) {
        say(noteOfChain(open.connectionId, 'onBeforeConnect', before.output));
    }

    if (!before.result.ok) {
        throw new ScriptRefusal(before.result.error.message);
    }

    return before.result.value;
}

/** The handshake resolved as the app resolves it, with the network of the machine. */
async function resolved(run: OpeningRun) {
    const { place, open, scripts, oauth } = run.target;
    const guard = await guardOf(run);
    const gate = { assertUrl: assertSocketUrl, networkFor: scripts.networkFor, oauth };
    const { request, ...rest } = await resolveWsOpen(place, open, gate, guard);

    assertResolvedHost(request.url, run.target.host);

    const network = await scripts.networkFor(request.url);

    return { ...rest, request, network };
}

/** Opens the connection under test, the way the app opens it, once and with no retry. */
export async function openSocket(run: OpeningRun): Promise<Opening> {
    const { target, socket, signal } = run;
    const { open, place } = target;
    let url: string | undefined;

    try {
        const to = await unlessAborted(resolved(run), signal);

        if (to === undefined) {
            return { error: failureOf(undefined, signal) };
        }

        url = to.request.url;

        await socket.dial(
            { ...to.request, reconnect: NO_RETRIES, ...networkFieldsOf(to.network) },
            signal,
        );

        const filters = to.request.subscriptions?.map(({ destination }) => destination);

        return {
            url,
            asked: new Set(filters).size,
            secretsOff: to.secretsOff,
            withheld: to.withheld,
            withheldCauses: to.withheldCauses,
            entry: {
                environmentId: to.environmentId,
                transport: open.transport,
                workspaceId: open.workspaceId,
                scripts: open.scripts,
                secretsOff: to.secretsOff,
                offCause: to.offCause,
                place,
            },
        };
    } catch (error) {
        return { ...(url === undefined ? {} : { url }), error: failureOf(error, signal) };
    }
}
