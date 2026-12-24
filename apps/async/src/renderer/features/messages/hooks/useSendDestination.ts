import { useSyncExternalStore } from 'react';

import type { MessageKind } from '../../../composer/composed-kind.js';
import { onlyLiveTarget } from '../../../outbound/only-live-target.js';
import { subscribeOutbound } from '../../../outbound/outbound-registry.js';
import { targetsFor } from '../../../outbound/targets-for.js';

/**
 * Where a send goes without asking, read before the press: the connection, by name, and the
 * environment it resolves against. No name means the press will ask.
 */
export function useSendDestination(kind: MessageKind): {
    environmentId: string | null;
    name: string | null;
} {
    const name = useSyncExternalStore(
        subscribeOutbound,
        () => onlyLiveTarget(targetsFor(kind))?.name ?? null,
    );
    const environmentId = useSyncExternalStore(
        subscribeOutbound,
        () => onlyLiveTarget(targetsFor(kind))?.environmentId ?? null,
    );

    return { environmentId, name };
}
