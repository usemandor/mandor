import type { OriginCheck, Result } from '@mandor/ipc';

import { bridge } from '@mandor/shell';

/**
 * Asks main whether an origin answers. A refusal to answer is an answer — `reachable: false` —
 * and paints the row; only a request that cannot be asked is a failure of the channel. Attended
 * is a check someone asked for: the system may ask them to sign in.
 */
export function checkOrigin(id: string, attended: boolean): Promise<Result<OriginCheck>> {
    return bridge.origin.check({ id, attended });
}
