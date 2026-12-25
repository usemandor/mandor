import { describe, expect, it } from 'vitest';

import { openImports } from '../../src/import/open-imports.js';
import { fixtureFormat } from '../interop/fixture-format.js';

describe('what importing keeps for a whole run', () => {
    it('starts with an empty list, and empties it on the way out', () => {
        const imports = openImports({
            formats: [fixtureFormat],
            stores: [],
            folderSettings: [],
            importWorker: 'import-worker.js',
            kind: 'sync',
            userDataDir: 'user-data',
            language: () => 'en',
            logger: { log: () => undefined, flush: () => Promise.resolve() },
        });

        imports.tray.add(
            [
                {
                    file: 'a.har',
                    chosen: true,
                    source: { name: 'a.har', text: '' },
                    bytes: 0,
                    problem: { code: 'too-big', megabytes: 300 },
                },
            ],
            { scope: 'workspace' },
            { id: 'local', root: 'nowhere' },
        );
        imports.close();

        expect(imports.tray.rows()).toEqual([]);
    });
});
