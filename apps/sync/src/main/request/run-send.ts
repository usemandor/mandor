import { requestSendRequestSchema, type SendResult } from '@mandor/ipc';
import { sendItem, type ReadSecretValue, type SendItemDeps } from '@mandor/runner';

import { inOpenOrigin } from './in-open-origin.js';

/**
 * What every request that leaves Sync asks of the app, a send or a question: how a kept value is
 * read, how a url reaches the network, the transport of Request and where tokens are kept.
 */
export type SendDeps = Pick<SendItemDeps, 'networkFor' | 'transport' | 'oauth'> & {
    readSecret: ReadSecretValue;
};

/** The sends in flight, by the id the window gave them: how a cancel finds its request. */
export type Inflight = Map<string, AbortController>;

/**
 * Sends the request the window shows and answers its response. The request is resolved in main,
 * against the environment of the open origin, from what the window wrote: the renderer never
 * chooses what gets dialed. The send is runner's; this is the window's door to it.
 */
export async function runSend(
    deps: SendDeps & SendItemDeps,
    inflight: Inflight,
    raw: unknown,
): Promise<SendResult> {
    const read = inOpenOrigin(requestSendRequestSchema, raw, deps.readSecret);

    if (!read.ok) {
        return read;
    }

    const { input, place } = read.value;
    const controller = new AbortController();

    inflight.set(input.sendId, controller);

    try {
        return await sendItem(deps, place, input, controller.signal);
    } finally {
        inflight.delete(input.sendId);
    }
}
