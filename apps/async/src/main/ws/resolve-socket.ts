import type { WsOpenRequest } from '@mandor/ipc';
import {
    type AssertSocketUrl,
    type ChainResult,
    type ConnectionGuard,
    type DialNetwork,
    type EnvironmentPlace,
    type EventNote,
    type NetworkFor,
    noteOfChain,
    type OAuthAccess,
    type OpenedSocket,
    resolveWsOpen,
    type SecretsOff,
    type SocketOpenRequest,
} from '@mandor/runner';

/** What the person sent when they connected, and where the work of it is kept. */
export type SocketInput = WsOpenRequest & { place: EnvironmentPlace };

/** What resolving a handshake asks of main. */
export type ResolveDeps = { assertUrl: AssertSocketUrl; networkFor: NetworkFor };

/** A handshake as it goes out now: the slot it takes, the request and the road to it. */
export type ResolvedSocket = {
    entry: OpenedSocket;
    request: SocketOpenRequest;
    network: DialNetwork;
    /** The names of the secrets kept back from it. */
    withheld: string[];
};

type Gate = { guard: ConnectionGuard | undefined; oauth: OAuthAccess };

/**
 * Resolves what the person sent: variables, auth, and the proxy and certificates of the url it
 * comes to. An open and every later attempt to come back go through here, so what has changed
 * since, such as a token that ran out, is read again.
 */
export async function resolveSocket(
    { assertUrl, networkFor }: ResolveDeps,
    input: SocketInput,
    { guard, oauth }: Gate,
): Promise<ResolvedSocket> {
    const { place, ...open } = input;
    const resolved = await resolveWsOpen(place, open, { assertUrl, networkFor, oauth }, guard);

    return {
        entry: {
            environmentId: resolved.environmentId,
            transport: input.transport,
            workspaceId: input.workspaceId,
            scripts: input.scripts,
            secretsOff: resolved.secretsOff,
            place,
        },
        request: resolved.request,
        network: await networkFor(resolved.request.url),
        withheld: resolved.withheld,
    };
}

/** The note of an `onBeforeConnect`, with how the handshake that followed it went out. */
export function beforeConnectNote(
    connectionId: string,
    said: ChainResult,
    { secretsOff, withheld }: { secretsOff: SecretsOff; withheld: string[] },
): EventNote {
    return {
        ...noteOfChain(connectionId, 'onBeforeConnect', said),
        withheld,
        ...(secretsOff === null ? {} : { secretsOff }),
    };
}
