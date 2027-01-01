import type { SubscriptionEntry } from '@mandor/schema';

import type { EnvironmentPlace } from '../environment/environment-scope.js';
import {
    heldBy,
    resolverOf,
    type SentThrough,
    type Withheld,
    withheldIn,
} from './resolve-ws-send.js';
import type { SocketSubscription } from './socket-requests.js';
import { type SetByScripts, socketScope } from './socket-scope.js';
import { socketSubscriptionOf } from './socket-subscription.js';

/** A subscription asked for on a socket that is already open, resolved as its frames are. */
export async function resolveWsSubscription(
    place: EnvironmentPlace,
    input: { workspaceId: string; subscription: SubscriptionEntry },
    socket: SentThrough,
    scriptValues?: SetByScripts,
): Promise<SocketSubscription & Withheld> {
    const at = {
        workspaceId: input.workspaceId,
        environmentId: socket.environmentId,
        parentPath: null,
    };
    const scope = await socketScope(place, at, scriptValues);
    const withheld = new Set<string>();
    const resolve = resolverOf(scope, socket.secretsOff, withheld);

    return {
        ...socketSubscriptionOf(input.subscription, resolve),
        ...withheldIn(withheld, heldBy(place, scope, socket)),
    };
}
