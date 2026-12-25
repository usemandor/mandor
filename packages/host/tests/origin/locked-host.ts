import { readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';

/** Where the origin says it lives: the only addresses an origin takes over http are encrypted. */
const ADDRESS = 'https://git.example.test/';

export type LockedHost = {
    url: string;
    /** Who the credential manager of the system was let ask, once per kind of answer. */
    letAsk: () => Promise<string[]>;
    close: () => void;
};

/**
 * A host that lets nobody in without a login, and a machine whose credential manager notes
 * whether git let it open its window. Both live in the config of the person: the manager as the
 * real one does, and the way from the address of the origin to the server of the test.
 */
export async function lockedHost(dir: string): Promise<LockedHost> {
    const notes = join(dir, 'let-ask.txt').replaceAll('\\', '/');
    const manager = join(dir, 'manager.sh').replaceAll('\\', '/');

    await writeFile(
        manager,
        `#!/bin/sh\nif [ "$GCM_INTERACTIVE" = 0 ]; then echo nobody; else echo person; fi >> '${notes}'\n`,
        { mode: 0o755 },
    );

    const server = createServer((_request, response) => {
        response.writeHead(401, { 'www-authenticate': 'Basic realm="team"' }).end();
    });
    const { promise, resolve } = Promise.withResolvers<undefined>();

    server.listen(0, '127.0.0.1', () => {
        resolve(undefined);
    });
    await promise;

    const { port } = server.address() as AddressInfo;
    const config = join(dir, 'config-with-manager');

    await writeFile(
        config,
        `[credential]\n\thelper = ${manager}\n` +
            `[url "http://127.0.0.1:${String(port)}/"]\n\tinsteadOf = ${ADDRESS}\n`,
    );
    process.env['GIT_CONFIG_GLOBAL'] = config;

    return {
        url: `${ADDRESS}team/api.git`,
        letAsk: async () => {
            const noted = await readFile(notes, 'utf8');

            return [...new Set(noted.trim().split('\n'))];
        },
        close: () => {
            server.close();
            server.closeAllConnections();
        },
    };
}
