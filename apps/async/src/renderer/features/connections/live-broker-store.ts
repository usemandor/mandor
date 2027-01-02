import type { WsActivityPush } from '@mandor/ipc';
import { scopeToOrigin } from '@mandor/shell';
import { createStore } from 'zustand/vanilla';

import { heardOf, type LiveBroker } from './lib/heard-broker.js';

type LiveBrokerStore = {
    byConnection: Readonly<Record<string, LiveBroker>>;
    /** Forgets all a broker said of a connection: its id goes on as the one of another. */
    forget: (connectionId: string) => void;
    /** Forgets what was granted: the next socket asks again. */
    forgetSubscriptions: (connectionId: string) => void;
    hear: (push: WsActivityPush) => void;
    reset: () => void;
};

export const liveBrokerStore = scopeToOrigin(
    createStore<LiveBrokerStore>()((set) => ({
        byConnection: {},
        forget: (connectionId) => {
            set(({ byConnection }) => ({
                byConnection: Object.fromEntries(
                    Object.entries(byConnection).filter(([each]) => each !== connectionId),
                ),
            }));
        },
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
