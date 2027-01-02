import type { WsCallSendRequest } from '@mandor/ipc';

import type { EnvironmentPlace } from '../environment/environment-scope.js';
import {
    frameScope,
    heldBy,
    type SentThrough,
    type Withheld,
    withheldIn,
} from './resolve-ws-send.js';
import type { SetByScripts } from './socket-scope.js';

/** What of a call says which values its message resolves against, and the message as written. */
type WrittenMessage = Pick<WsCallSendRequest, 'itemPath' | 'message' | 'workspaceId'>;

/**
 * One message of a gRPC call, its variables resolved as a frame of the connection resolves them:
 * the window hands over the template, never the value of a secret.
 */
export async function resolveWsCall(
    place: EnvironmentPlace,
    input: WrittenMessage,
    socket: SentThrough,
    scriptValues?: SetByScripts,
): Promise<{ message: string } & Withheld> {
    const { scope, resolve, withheld } = await frameScope(place, input, socket, scriptValues);
    const message = resolve(input.message);

    return { message, ...withheldIn(withheld, heldBy(place, scope, socket)) };
}
