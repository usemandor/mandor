import { describe, expect, it } from 'vitest';

import { contentsParts } from '../src/lib/contents-parts.js';

describe('what a workspace holds', () => {
    it('names each kind it has something of, connections first', () => {
        expect(contentsParts({ connections: 1, collections: 2, docs: 3, environments: 4 })).toEqual(
            [
                { key: 'contentsConnections', count: 1 },
                { key: 'contentsCollections', count: 2 },
                { key: 'contentsEnvironments', count: 4 },
                { key: 'contentsDocs', count: 3 },
            ],
        );
    });

    it('names nothing of an empty one', () => {
        expect(contentsParts({ connections: 0, collections: 0, docs: 0, environments: 0 })).toEqual(
            [],
        );
    });
});
