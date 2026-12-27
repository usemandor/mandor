import type { Empty, Result, ScriptsWriteTrustRequest } from '@mandor/ipc';

import { bridge } from '../bridge.js';
import { onScriptsForgotten } from './forget-scripts.js';

const listeners = new Set<() => void>();

/**
 * Trusts a workspace on this machine, or takes the trust back: with it every script of the
 * workspace runs without asking. Whoever shows one of its scripts hears of it once main wrote it.
 */
export async function trustWorkspace(request: ScriptsWriteTrustRequest): Promise<Result<Empty>> {
    const result = await bridge.scripts.writeTrust(request);

    if (result.ok) {
        for (const listener of [...listeners]) {
            listener();
        }
    }

    return result;
}

/**
 * Hears that scripts of this window may run or wait where they did not: a workspace trusted, or no
 * longer, or every approval forgotten. The answer stops listening.
 */
export function onApprovalsChange(listener: () => void): () => void {
    const stopForgotten = onScriptsForgotten(listener);

    listeners.add(listener);

    return () => {
        listeners.delete(listener);
        stopForgotten();
    };
}
