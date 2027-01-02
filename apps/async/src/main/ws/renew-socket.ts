import { systemOAuthAccess } from '@mandor/host';
import {
    type ChainResult,
    type ConnectionScriptDeps,
    type EventNote,
    networkFieldsOf,
    type OAuthAccess,
    type OpenedSocket,
    scriptsBeforeConnect,
    type SocketOpenRequest,
} from '@mandor/runner';
import { RenewalError } from '@mandor/transport-async';

import { renewalRefusal } from './renewal-refusal.js';
import {
    beforeConnectNote,
    resolveSocket,
    type ResolveDeps,
    type ResolvedSocket,
    type SocketInput,
} from './resolve-socket.js';
import type { SubscriptionNames } from './subscription-names.js';

/** What a later attempt needs of main: what an open needs, but for the port that carries it. */
export type RenewDeps = ResolveDeps & {
    opened: Map<string, OpenedSocket>;
    names: SubscriptionNames;
    scripts?: ConnectionScriptDeps | undefined;
    onScriptNote?: ((note: EventNote) => void) | undefined;
};

/**
 * No sign-in: a token kept, renewed or granted to the program will do, and a flow that needs the
 * person at a browser fails the attempt. Only connecting by hand opens one.
 */
function unattended(): OAuthAccess {
    return { store: systemOAuthAccess.store };
}

/** What a script said on a later attempt, as the window hears it on the first. */
function tell(
    deps: RenewDeps,
    connectionId: string,
    output: ChainResult | undefined,
    resolved: ResolvedSocket | undefined,
): void {
    if (output === undefined) {
        return;
    }

    deps.onScriptNote?.(
        beforeConnectNote(connectionId, output, {
            secretsOff: resolved?.entry.secretsOff ?? null,
            withheld: resolved?.withheld ?? [],
        }),
    );
}

/**
 * The handshake resolved again, with `onBeforeConnect` run again before it. What the script said
 * reaches the window whatever follows it, unless the attempt was cut.
 */
async function resolveAgain(
    deps: RenewDeps,
    input: SocketInput,
    signal: AbortSignal,
): Promise<ResolvedSocket> {
    const before =
        deps.scripts === undefined
            ? undefined
            : await scriptsBeforeConnect(deps.scripts, input.place, input, signal);
    let resolved: ResolvedSocket | undefined;

    try {
        if (before?.result.ok === false) {
            throw new RenewalError('script', before.result.error.message);
        }

        resolved = await resolveSocket(deps, input, {
            guard: before?.result.value,
            oauth: unattended(),
        });

        return resolved;
    } finally {
        if (!signal.aborted) {
            tell(deps, input.connectionId, before?.output, resolved);
        }
    }
}

/**
 * How the socket of `entry` is asked for again before each attempt to come back, from what the
 * person sent when they connected and not from what they are editing since; the subscriptions are
 * the ones switched on by then. The new socket takes
 * the slot before it dials, so its scripts and its sends answer to what it was resolved with;
 * a slot that another open holds by then is left alone.
 */
export function renewSocket(
    deps: RenewDeps,
    input: SocketInput,
    entry: OpenedSocket,
): NonNullable<SocketOpenRequest['renew']> {
    const id = input.connectionId;
    let held = entry;

    async function renew(signal: AbortSignal): Promise<SocketOpenRequest> {
        const lines = deps.names.renewing(id);
        const now = { ...input, subscriptions: lines.entries };
        const next = await resolveAgain(deps, now, signal).catch((error: unknown) => {
            throw error instanceof RenewalError ? error : renewalRefusal(error);
        });

        if (signal.aborted || deps.opened.get(id) !== held) {
            throw new RenewalError('unknown');
        }

        held = next.entry;
        deps.opened.set(id, held);

        const subscriptions = lines.settle(next.request.subscriptions);

        return { ...next.request, ...networkFieldsOf(next.network), subscriptions, renew };
    }

    return renew;
}
