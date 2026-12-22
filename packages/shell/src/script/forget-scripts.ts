import type { Empty, Result } from '@mandor/ipc';

import { bridge } from '../bridge.js';

const listeners = new Set<() => void>();

/**
 * Forgets every approval of this machine, and with them what scripts set. Whoever shows any of it
 * hears of it once main forgot: a feature that asks for it does not know who else was showing it.
 */
export async function forgetScripts(): Promise<Result<Empty>> {
    const result = await bridge.scripts.forget();

    if (result.ok) {
        for (const listener of [...listeners]) {
            listener();
        }
    }

    return result;
}

/** Hears that this machine forgot its scripts; the answer stops listening. */
export function onScriptsForgotten(listener: () => void): () => void {
    listeners.add(listener);

    return () => {
        listeners.delete(listener);
    };
}
