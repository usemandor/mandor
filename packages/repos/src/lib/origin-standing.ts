import type { SyncNotice } from '@mandor/shell';

import { healthDotState, type OriginHealth } from './origin-health.js';

const NOTICE_DOTS = {
    syncConflict: 'connecting',
    syncFailed: 'error',
    syncing: 'connecting',
} as const;

const STATUS_KEYS = {
    available: 'statusAvailable',
    checking: 'statusChecking',
    reachable: 'statusReachable',
    unreachable: 'statusUnreachable',
} as const;

export type OriginStanding = {
    key: (typeof STATUS_KEYS)[OriginHealth] | SyncNotice;
    dot: 'connected' | 'connecting' | 'error';
};

/** What is said of an origin: its synchronization when it has a word, its health if not. */
export function originStandingOf(health: OriginHealth, notice: SyncNotice | null): OriginStanding {
    if (notice === null) {
        return { key: STATUS_KEYS[health], dot: healthDotState(health) };
    }

    return { key: notice, dot: NOTICE_DOTS[notice] };
}
