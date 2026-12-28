import { listOrigins, type StoredOrigin } from '@mandor/store-fs';

import { NO_ORIGIN_YET, type McpContext } from '../mcp/mcp-context.js';
import type { AppName } from './app-names.js';
import { userDataOf } from './known-repos.js';

/** A server told to serve some folders only has no business with the list of the machine. */
export const SERVES_FOLDERS =
    'This server serves only the folders it was started with, not the origins of this machine.';

/** The origin of an app by the name the person knows it by, within what the server serves. */
export async function foundOrigin(
    context: McpContext,
    app: AppName,
    name: string,
): Promise<StoredOrigin> {
    if (context.repos.length > 0) {
        throw new Error(SERVES_FOLDERS);
    }

    const listed = await listOrigins(userDataOf(context.io.appData, app));
    const served = listed.filter(
        (origin) => context.origin === null || origin.name === context.origin,
    );
    const found = served.find((origin) => origin.name === name);

    if (served.length === 0) {
        throw new Error(NO_ORIGIN_YET);
    }

    if (found === undefined) {
        const names = served.map((origin) => origin.name).join(', ');

        throw new Error(`No origin is named "${name}". The origins here: ${names}.`);
    }

    return found;
}
