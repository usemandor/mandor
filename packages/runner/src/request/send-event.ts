import type { RequestSendRequest, SendResult } from '@mandor/ipc';
import type { FolderChainLevel } from '@mandor/schema';
import type { SendBody } from '@mandor/transport-sync';

import type { BodyHold } from './body-holds.js';
import type { NamedSecret } from './named-secrets.js';
import type { Unfilled } from './unfilled-names.js';
import type { WithheldCauses } from './withheld-causes.js';

/**
 * What left the machine: the request after its variables were resolved, and its body. A big one
 * is not held: it says where it is read from again.
 */
export type SentRequest = {
    method: string;
    url: string;
    headers: [string, string][];
    bytes: SendBody | undefined;
};

/**
 * A send that ended, told to whoever watches sends. `sent` is undefined when it ended before
 * anything was resolved, and then there is nothing to remember: no request ever existed.
 */
export type SendEvent = {
    /** The origin the send was made in: it may have changed by the time the send ends. */
    root: string;
    input: RequestSendRequest;
    startedAt: Date;
    sent: SentRequest | undefined;
    /** The names it left written for want of a value; absent when it was never resolved. */
    unfilled?: Unfilled | undefined;
    /** Why each secret the guard kept back stayed. */
    withheldCauses?: WithheldCauses | undefined;
    /** The folders above the item, the closest first, as this send read them. */
    chain?: readonly FolderChainLevel[] | undefined;
    /** The secrets it resolved with, by the name of their variable; absent when it never did. */
    secrets?: readonly NamedSecret[] | undefined;
    outcome: SendResult;
    /** What keeps the bodies of the send, until the watcher is done: one it stores goes in too. */
    hold?: BodyHold | undefined;
};

/** Watches the end of every send. It answers after it is done and never decides the answer. */
export type SendObserver = (event: SendEvent) => Promise<void>;
