import type { SendableBody } from '@mandor/schema';
import type { CookiePort, SyncResponse } from '@mandor/transport-sync';

import type { OAuthAccess } from '../auth/oauth/token-for.js';
import type { EnvironmentPlace } from '../environment/environment-scope.js';
import type { NetworkFor } from '../network/network-for.js';
import type { BodyHold } from './body-holds.js';
import type { GuardedRequest, SendGuard } from './guarded-resolution.js';
import type { HttpSendRequest } from './http-send.js';
import type { LiveAnswer } from './live-answer.js';
import type { SentRequest } from './send-event.js';
import type { SyncTransport } from './sync-transport.js';
import type { Unfilled } from './unfilled-names.js';

/** What dispatching needs of whoever sends: where the request is resolved and how it reaches the network. */
export type DispatchContext = {
    place: EnvironmentPlace;
    networkFor: NetworkFor;
    /** The transport of Request: the app and the CLI hand it in, runner never loads it. */
    transport: SyncTransport;
    /** Where an OAuth2 token is kept, and how a person signs in, where one can. */
    oauth: OAuthAccess;
    /** The jar of the environment: asked on every hop. Absent, the send carries no cookie but its own. */
    cookies?: CookiePort | undefined;
    /** Told what is about to leave, before it does, so a send that fails still knows what it was. */
    onSent?: ((sent: SentRequest) => void) | undefined;
    /** Keeps what the send spills from removal until its entry names it. Absent, nobody will. */
    hold?: BodyHold | undefined;
    /** The root whose store keeps what the send spills; that of the origin when absent. */
    bodiesRoot?: string | undefined;
    /** The scripts a send of the person ran. Absent: a question of the app, which runs none. */
    guard?: SendGuard | undefined;
    /** Told what the guard left the send with once it is resolved: what it withheld, and why. */
    onGuarded?: ((guarded: GuardedRequest | undefined) => void) | undefined;
    /** Told the names the request left written for want of a value. */
    onUnfilled?: ((unfilled: Unfilled) => void) | undefined;
    /** Hears an answer of events while it arrives. */
    live?: LiveAnswer | undefined;
};

/** What a caller that is not a send changes of how the answer is held; each one is optional. */
export type DispatchOverrides = {
    /** Where a response body stops being held in memory and goes to disk. */
    spillThresholdBytes?: number | undefined;
    /** The most a body may bring, decoded; the tighter of this and the request's own limit wins. */
    maxResponseBytes?: number | undefined;
};

/** The answer, the kind of body that asked for it, and the URL it was asked of, variables resolved. */
export type Dispatched = {
    bodyType: SendableBody['type'];
    response: SyncResponse;
    url: string;
    /** The type the body of an answer reads as, when what came over the wire does not say it. */
    answerType?: string | undefined;
};

/** The request of a window: what a send carries, without the id of the send. */
export type DispatchInput = Omit<HttpSendRequest, 'sendId'>;
