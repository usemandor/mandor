import { listOrigins, readActiveOrigin, type StoredOrigin } from '@mandor/store-fs';

import { hasOriginCopy } from './origin-copy.js';

/** The origin a start goes back to, and whether there was one it could not go back to. */
export type RememberedOrigin = { origin: StoredOrigin | null; lost: boolean };

const NONE: RememberedOrigin = { origin: null, lost: false };
const LOST: RememberedOrigin = { origin: null, lost: true };

/**
 * The origin the app was left in, as long as it can open with no network: listed, and with its
 * copy on this machine. Bringing a copy down is for a switch, with someone there to sign in.
 */
export async function rememberedOrigin(userDataDir: string): Promise<RememberedOrigin> {
    try {
        const id = await readActiveOrigin(userDataDir);

        if (id === null) {
            return NONE;
        }

        const origin = (await listOrigins(userDataDir)).find((each) => each.id === id);
        const usable = origin !== undefined && (await hasOriginCopy(origin));

        return usable ? { origin, lost: false } : LOST;
    } catch {
        return LOST;
    }
}
