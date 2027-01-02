import { itemTitle } from '@mandor/collections';
import { envStore } from '@mandor/env';
import type { RequestSendRequest } from '@mandor/ipc';
import {
    effectiveRequestSettings,
    type RequestSettings,
    type RequestSettingsOverrides,
    type SendableItem,
    type SendableKind,
} from '@mandor/schema';

import { requestDefaultsStore } from '../request-defaults-store.js';
import { requestsStore } from '../requests-store.js';
import { requestPartsOf } from './request-parts.js';

/** What of the effective settings a kind sends: all of them, but what it decides on its own. */
type Followed = (
    effective: RequestSettings,
    own: RequestSettingsOverrides,
) => RequestSettingsOverrides;

function every(effective: RequestSettings): RequestSettingsOverrides {
    return effective;
}

const FOLLOWED: Readonly<Record<SendableKind, Followed>> = {
    graphql: every,
    // A gRPC call receives more by itself than the limit of the app allows a response of HTTP.
    grpc: (effective, own) => ({ ...effective, maxResponseSizeMiB: own.maxResponseSizeMiB }),
    request: every,
};

/**
 * The request as it goes out: what it kept of its own settings, over the defaults of the app.
 * Main fills nothing from the defaults, which live here; it only reads what arrives.
 */
export function withRequestDefaults<T extends SendableItem>(request: T): T {
    const effective = effectiveRequestSettings(
        request.settings,
        requestDefaultsStore.getState().defaults,
    );

    return { ...request, settings: FOLLOWED[request.kind](effective, request.settings) };
}

export type SendInput = Omit<RequestSendRequest, 'sendId'>;

/**
 * What main needs to resolve the request of a resource as a send would: the request as the store
 * holds it, which is as the screen shows it, with the defaults it follows, where it lives in the
 * collection — nowhere, for one saved nowhere yet — and the environment active in its workspace.
 * `null` while the resource is not loaded.
 */
export function sendInputOf(resource: string): SendInput | null {
    return inputOf(resource, withRequestDefaults);
}

/**
 * What main needs to write the request of a resource as code: as for a send, but with only the
 * settings the request kept. A default of the app is not the request's to say, and written into
 * every command it would read as something the user asked for. Encoding switched off is the
 * exception: it changes the url itself, which has to be the one that would leave.
 */
export function snippetInputOf(resource: string): SendInput | null {
    return inputOf(resource, withUrlEncodingOff);
}

/** The request saying it sends its url as typed, where the defaults of the app are what say so. */
function withUrlEncodingOff<T extends SendableItem>(request: T): T {
    const { encodeUrl } = withRequestDefaults(request).settings;

    return encodeUrl === false
        ? { ...request, settings: { ...request.settings, encodeUrl } }
        : request;
}

/**
 * The request under the name the tree shows now: a rename made while the tab stayed open moves the
 * tree and the file, not the draft read before. Main names the request with it where a script of
 * it breaks, and the console heads the send with it. One the tree does not hold keeps its own.
 */
function named<T extends SendableItem>(resource: string, request: T): T {
    const shown = itemTitle(resource);

    return shown === '' ? request : { ...request, name: shown };
}

function inputOf(
    resource: string,
    settled: (request: SendableItem) => SendableItem,
): SendInput | null {
    const parts = requestPartsOf(resource);
    const request = requestsStore.getState().requests[resource];

    if (parts === null || request === undefined) {
        return null;
    }

    return {
        environmentId: envStore.getState().activeEnvironmentIds[parts.workspaceId] ?? null,
        itemPath: parts.path,
        request: named(resource, settled(request)),
        workspaceId: parts.workspaceId,
    };
}
