import type { WsActivityPush, WsSubscriptionState } from '@mandor/ipc';
import { scopeToOrigin } from '@mandor/shell';
import { createStore } from 'zustand/vanilla';

import { heardOf } from './lib/heard-broker.js';

/** What a broker has said of one connection while it was open. */
export type LiveBroker = {
    /** The client id of the last connection: the one written, or the one the broker gave. */
    clientId?: string | undefined;
    /** What became of each subscription, by the filter as the connection writes it. */
    subscriptions: Readonly<Record<string, WsSubscriptionState>>;
    /**
     * Each filter as it was resolved, by how it is written. Kept once the socket is gone: what
     * arrived through one is still on the timeline.
     */
    filters?: Readonly<Record<string, string>> | undefined;
};

type LiveBrokerStore = {
    byConnection: Readonly<Record<string, LiveBroker>>;
    /** Forgets what was granted: the next socket asks again. */
    forgetSubscriptions: (connectionId: string) => void;
    hear: (push: WsActivityPush) => void;
    reset: () => void;
};

export const liveBrokerStore = scopeToOrigin(
    createStore<LiveBrokerStore>()((set) => ({
        byConnection: {},
        forgetSubscriptions: (connectionId) => {
            set(({ byConnection }) => {
                const held = byConnection[connectionId];

                if (held === undefined) {
                    return {};
                }

                return {
                    byConnection: {
                        ...byConnection,
                        [connectionId]: { ...held, subscriptions: {} },
                    },
                };
            });
        },
        hear: (push) => {
            set(({ byConnection }) => {
                const held = byConnection[push.connectionId];
                const heard = heardOf(held, push);

                if (heard === undefined || heard === held) {
                    return {};
                }

                return { byConnection: { ...byConnection, [push.connectionId]: heard } };
            });
        },
        reset: () => {
            set({ byConnection: {} });
        },
    })),
);
