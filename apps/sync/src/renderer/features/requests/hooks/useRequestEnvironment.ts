import { useRulingEnvironment } from '@mandor/env';
import type { Environment } from '@mandor/schema';

import { requestPartsOf } from '../lib/request-parts.js';

/**
 * The environment a send of this request resolves against: the active one of the workspace the
 * request lives in, saved or not, which is where main looks too. Reading the workspace the
 * window shows would paint one thing and send another the day a tab of another workspace is open.
 */
export function useRequestEnvironment(resource: string): Environment | undefined {
    return useEnvironmentOfWorkspace(requestPartsOf(resource)?.workspaceId);
}

/** The environment a send from the workspace resolves against: its active one, saved or not. */
export function useEnvironmentOfWorkspace(
    workspaceId: string | undefined,
): Environment | undefined {
    return useRulingEnvironment(workspaceId ?? null).environment;
}
