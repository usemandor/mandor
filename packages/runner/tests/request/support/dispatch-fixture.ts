import { createRequestItem } from '@mandor/schema';

import { memoryTokenStore } from '../../../src/auth/oauth/token-store.js';
import type { DispatchContext, DispatchInput } from '../../../src/request/dispatch-context.js';
import type { SentRequest } from '../../../src/request/send-event.js';
import { TRANSPORT, type SendFixture } from './send-fixture.js';

export const SIGNAL = new AbortController().signal;

/** The request of a window, sent in the environment that points at the local server. */
export function inputOf(request: Partial<DispatchInput['request']>): DispatchInput {
    return {
        workspaceId: 'payments',
        itemPath: 'orders/list',
        environmentId: 'local',
        request: { ...createRequestItem({ name: 'Echo' }), ...request },
    };
}

/** What dispatching needs of the sender: the repo of the fixture, the real transport, a direct network. */
export function contextOf(
    fixture: SendFixture,
    onSent?: (sent: SentRequest) => void,
): DispatchContext {
    return {
        place: { root: fixture.root, repo: 'demo', readSecret: () => Promise.resolve(null) },
        networkFor: () => Promise.resolve({ tls: {} }),
        transport: TRANSPORT,
        oauth: { store: memoryTokenStore() },
        onSent,
    };
}
